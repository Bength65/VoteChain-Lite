import { readFile } from "node:fs/promises";
import {
  ContractFactory,
  JsonRpcProvider,
  isAddress,
  parseEther,
} from "ethers";

const provider = new JsonRpcProvider("http://127.0.0.1:8545");

const { chainId } = await provider.getNetwork();

if (chainId !== 31337n) {
  throw new Error("Skriptet måste köras på Hardhats lokala nätverk.");
}

const voterAddress = process.argv[2];

if (!voterAddress || !isAddress(voterAddress)) {
  throw new Error("Ange en giltig plånboksadress.");
}

const artifact = JSON.parse(
  await readFile(
    new URL(
      "../artifacts/contracts/VoteChainLite.sol/VoteChainLite.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

const admin = await provider.getSigner(0);

const factory = new ContractFactory(
  artifact.abi,
  artifact.bytecode,
  admin,
);

const contract = await factory.deploy();

await contract.waitForDeployment();

const block = await provider.getBlock("latest");

if (!block) {
  throw new Error("Kunde inte läsa senaste blocket.");
}

const startTime = block.timestamp + 60;
const endTime = startTime + 86400;

await (
  await contract.createPoll(
    "Vilken dag passar bäst för nästa möte?",
    ["Lördag", "Söndag"],
    startTime,
    endTime,
  )
).wait();

await (
  await contract.setVoterEligibility(1n, voterAddress, true)
).wait();

await (
  await admin.sendTransaction({
    to: voterAddress,
    value: parseEther("1"),
  })
).wait();

await provider.send("evm_setNextBlockTimestamp", [startTime]);
await provider.send("evm_mine", []);

console.log("VoteChain Lite är redo för lokal testning.");
console.log("Kontraktsadress:", await contract.getAddress());
console.log("Nätverks-ID:", chainId.toString());
console.log("Omröstnings-ID: 1");
console.log("Röstberättigad plånbok:", voterAddress);