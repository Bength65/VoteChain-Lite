import assert from "node:assert/strict";
import { network } from "hardhat";

const CONTRACT_ADDRESS = "0x62e584cf202a730f984cef143c7a64331f9fb154";
const DEPLOYER_ADDRESS = "0xda21d96b55877000f5385c859b5680e031309a45";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();

assert.equal(chainId, 80002n, "Kör skriptet på Polygon Amoy med --network amoy.");
assert.notEqual(
  await ethers.provider.getCode(CONTRACT_ADDRESS),
  "0x",
  "Ingen kontraktskod hittades på adressen.",
);

const [signer] = await ethers.getSigners();
assert.ok(signer, "Inget konto hittades. Kontrollera AMOY_PRIVATE_KEY.");
assert.equal(
  (await signer.getAddress()).toLowerCase(),
  DEPLOYER_ADDRESS,
  "Använd Rabby-testkontot som driftsatte kontraktet.",
);

// Använd det befintliga kontraktet med Rabby-kontot som undertecknare.
const contract = await ethers.getContractAt("VoteChainLite", CONTRACT_ADDRESS, signer);

const title = "Vilken dag passar bäst för nästa möte?";
const options = ["Lördag", "Söndag"];

// Utgå från blockkedjans tid. Omröstningen öppnar om en timme
// och stänger ett dygn efter att den har öppnat.
const latestBlock = await ethers.provider.getBlock("latest");
assert.ok(latestBlock, "Kunde inte läsa det senaste blocket.");

const startTime = BigInt(latestBlock.timestamp) + 3600n;
const endTime = startTime + 86400n;

// Skicka transaktionen som sparar omröstningen.
const transaction = await contract.createPoll(title, options, startTime, endTime);
console.log("Transaktion för testomröstningen", transaction.hash);

const receipt = await transaction.wait();
assert.ok(receipt && receipt.status === 1, "Transaktionen bekräftades inte.");

// Hämta det faktiska omröstnings-ID:t från händelsen PollCreated.
const eventTopic = contract.interface.getEvent("PollCreated")!.topicHash;
const eventLog = receipt.logs.find(
  (log) =>
    log.address.toLowerCase() === CONTRACT_ADDRESS &&
    log.topics[0] === eventTopic,
);
assert.ok(eventLog, "Hittade inte PollCreated i transaktionskvittot.");

const event = contract.interface.parseLog(eventLog);
assert.ok(event, "Kunde inte läsa PollCreated.");
const pollId = event.args.pollId as bigint;

// Läs omröstningen från kontraktet och jämför med det vi skickade.
const poll = await contract.getPoll(pollId);
assert.equal(poll.title, title);
assert.deepEqual([...poll.options], options);
assert.equal(poll.startTime, startTime);
assert.equal(poll.endTime, endTime);

console.log("Omröstning läst och verifierad");
console.log("Kontraktsadress", CONTRACT_ADDRESS);
console.log("ID", pollId.toString());
console.log("Rubrik", poll.title);
console.log("Alternativ", [...poll.options].join(", "));
console.log("Start", new Date(Number(poll.startTime) * 1000).toISOString());
console.log("Slut", new Date(Number(poll.endTime) * 1000).toISOString());