import assert from "node:assert/strict";
import { JsonRpcProvider, Contract, formatEther } from "ethers";

// Anslut till Polygon Amoy utan privat nyckel.
const provider = new JsonRpcProvider(
  "https://polygon-amoy-bor-rpc.publicnode.com",
);

// Det slutliga optimerade kontraktet.
const CONTRACT_ADDRESS =
  "0xE5d8cd26E6ee4A47d736526d887509d2d89Ef3Ef";

// Transaktionen som driftsatte kontraktet.
const DEPLOYMENT_HASH =
  "0x59192950f7a3c45e15b4598d8af3df67f1bd46eb236abfd15d0995cb9c6c12d9";

// Funktioner som behövs för att läsa omröstningen och resultatet.
const ABI = [
  "function getPoll(uint256 pollId) view returns (tuple(string title, string[] options, uint256 startTime, uint256 endTime))",
  "function getVoteCount(uint256 pollId, uint256 optionIndex) view returns (uint256)",
];

try {
  // Kontrollera att anslutningen går till rätt nätverk.
  const network = await provider.getNetwork();

  assert.equal(network.chainId, 80002n);

  console.log("Nätverks-ID:", network.chainId.toString());

  // Kontrollera att kontraktskoden finns på blockkedjan.
  const code = await provider.getCode(CONTRACT_ADDRESS);

  assert.notEqual(code, "0x", "Kontraktet hittades inte.");

  console.log("Kontraktet finns:", CONTRACT_ADDRESS);

  // Verifiera den tidigare driftsättningen.
  const receipt =
    await provider.getTransactionReceipt(DEPLOYMENT_HASH);

  assert.ok(receipt, "Transaktionskvittot saknas.");
  assert.equal(receipt.status, 1);

  assert.equal(
    receipt.contractAddress?.toLowerCase(),
    CONTRACT_ADDRESS.toLowerCase(),
  );

  console.log("Driftsättning verifierad.");
  console.log("Förbrukad gas:", receipt.gasUsed.toString());

  console.log(
    "Driftsättningskostnad:",
    formatEther(receipt.fee),
    "POL",
  );

  // Anslut till kontraktet för läsning.
  const contract = new Contract(
    CONTRACT_ADDRESS,
    ABI,
    provider,
  );

  // Hämta styrelsens omröstning.
  const pollId = 1n;
  const poll = await contract.getPoll(pollId);

  assert.equal(
    poll.title,
    "Ska klubben arrangera en gemensam vårträff?",
  );

  assert.deepEqual([...poll.options], ["Ja", "Nej"]);

  console.log("");
  console.log("Omröstning:", poll.title);

  // Hämta röstantalet för respektive alternativ.
  const yesVotes = await contract.getVoteCount(pollId, 0n);
  const noVotes = await contract.getVoteCount(pollId, 1n);

  const totalVotes = yesVotes + noVotes;

  console.log("Ja:", yesVotes.toString());
  console.log("Nej:", noVotes.toString());
  console.log("Totalt:", totalVotes.toString());

  // Verifiera resultatet från demonstrationen.
  assert.equal(yesVotes, 5n);
  assert.equal(noVotes, 2n);
  assert.equal(totalVotes, 7n);

  console.log("");
  console.log("VoteChain Lite är verifierat på Polygon Amoy!");
} finally {
  // Stäng nätverksanslutningen när verifieringen är klar.
  provider.destroy();
}