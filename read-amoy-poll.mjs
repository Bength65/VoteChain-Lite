import assert from "node:assert/strict";
import { Contract, JsonRpcProvider } from "ethers";

const provider = new JsonRpcProvider("https://polygon-amoy-bor-rpc.publicnode.com");
const contractAddress = "0x62e584cf202a730f984cef143c7a64331f9fb154";
const pollId = 1n;

const { chainId } = await provider.getNetwork();
assert.equal(chainId, 80002n, "Anslutningen måste gå till Polygon Amoy.");

const abi = [
  "function getPoll(uint256 pollId) view returns (tuple(string title, string[] options, uint256 startTime, uint256 endTime))",
];
const contract = new Contract(contractAddress, abi, provider);
const poll = await contract.getPoll(pollId);

// Jämför frågan och alternativen med det ursprungliga testet,
// och tiderna med värdena i den bekräftade händelseloggen.
assert.equal(poll.title, "Vilken dag passar bäst för nästa möte?");
assert.deepEqual([...poll.options], ["Lördag", "Söndag"]);
assert.equal(poll.startTime, 0x6b22dfbbn);
assert.equal(poll.endTime, 0x6b24313bn);

console.log("Omröstning läst och verifierad");
console.log("ID", pollId.toString());
console.log("Rubrik", poll.title);
console.log("Alternativ", [...poll.options].join(", "));
console.log("Start", new Date(Number(poll.startTime) * 1000).toISOString());
console.log("Slut", new Date(Number(poll.endTime) * 1000).toISOString());