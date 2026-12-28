import assert from "node:assert/strict";
import { network } from "hardhat";

const CONTRACT_ADDRESS =
  "0xe5d8cd26e6ee4a47d736526d887509d2d89ef3ef";

const ADMIN_ADDRESS =
  "0xda21d96b55877000f5385c859b5680e031309a45";

const boardMembers = [
  {
    role: "Ordförande",
    address: "0x87edc5c958acaddc51d9a511a500d1cfa788ab38",
  },
  {
    role: "Vice ordförande",
    address: "0x55a685d52f7c85a16e1bbc340cac114c1a62a502",
  },
  {
    role: "Kassör",
    address: "0x53f7254abc7ce10d5ed4683a40dff147097691a1",
  },
  {
    role: "Sekreterare",
    address: "0xa41bd95747e63a771767e11590e9d889eb2984dd",
  },
  {
    role: "Ledamot 1",
    address: "0x7a52690f25b04366f5f6a3c6a01c47278690e1b0",
  },
  {
    role: "Ledamot 2",
    address: "0x27b9d5f6d3d166290e94290a6fc6d89b421cb24f",
  },
  {
    role: "Ledamot 3",
    address: "0x3baa97625efdcbedf4f0c0ef4de9fcaf5dc1a0c1",
  },
];

const { ethers } = await network.create();

const { chainId } = await ethers.provider.getNetwork();

assert.equal(chainId, 80002n, "Fel nätverk.");

const [admin] = await ethers.getSigners();

assert.ok(admin, "Administratörens konto saknas.");

const adminAddress = await admin.getAddress();

assert.equal(
  adminAddress.toLowerCase(),
  ADMIN_ADDRESS,
  "Fel administratörskonto.",
);

assert.notEqual(
  await ethers.provider.getCode(CONTRACT_ADDRESS),
  "0x",
  "Kontraktet kunde inte hittas.",
);

for (const member of boardMembers) {
  assert.ok(
    ethers.isAddress(member.address),
    `Ogiltig adress för ${member.role}`,
  );
}

const uniqueAddresses = new Set(
  boardMembers.map((member) => member.address.toLowerCase()),
);

assert.equal(uniqueAddresses.size, 7);

assert.equal(
  await ethers.provider.getTransactionCount(adminAddress, "latest"),
  await ethers.provider.getTransactionCount(adminAddress, "pending"),
  "Administratören har en väntande transaktion.",
);

const contract = await ethers.getContractAt(
  "VoteChainLite",
  CONTRACT_ADDRESS,
  admin,
);

const title = "Ska klubben arrangera en gemensam vårträff?";
const options = ["Ja", "Nej"];

const pollId = 1n;

async function gasOverrides(estimatedGas: bigint) {
  const block = await ethers.provider.getBlock("latest");

  assert.ok(
    block && block.baseFeePerGas !== null,
    "Kunde inte läsa gaspriset.",
  );

  const feeData = await ethers.provider.getFeeData();

  const minimumPriorityFee = ethers.parseUnits("40", "gwei");

  const priorityFee =
    feeData.maxPriorityFeePerGas !== null &&
    feeData.maxPriorityFeePerGas > minimumPriorityFee
      ? feeData.maxPriorityFeePerGas
      : minimumPriorityFee;

  const maxFee = block.baseFeePerGas * 2n + priorityFee;

  const gasLimit = (estimatedGas * 120n + 99n) / 100n;

  const maxCost = gasLimit * maxFee;
  const balance = await ethers.provider.getBalance(adminAddress);

  assert.ok(
    balance >= maxCost,
    "Administratören behöver mer test-POL.",
  );

  return {
    gasLimit,
    maxFeePerGas: maxFee,
    maxPriorityFeePerGas: priorityFee,
  };
}

console.log("Ansluten till Polygon Amoy.");
console.log("Kontrakt:", CONTRACT_ADDRESS);
console.log("Administratör:", adminAddress);

let poll = await contract.getPoll(pollId);

if (poll.startTime === 0n) {
  const latestBlock = await ethers.provider.getBlock("latest");

  assert.ok(latestBlock, "Kunde inte läsa blockkedjans tid.");

  const startTime = BigInt(latestBlock.timestamp) + 300n;

  const endTime = startTime + 172800n;

  const estimatedGas = await contract.createPoll.estimateGas(
    title,
    options,
    startTime,
    endTime,
  );

  const transaction = await contract.createPoll(
    title,
    options,
    startTime,
    endTime,
    await gasOverrides(estimatedGas),
  );

  console.log("Skapar omröstning:", transaction.hash);

  const receipt = await transaction.wait(1, 120000);

  assert.ok(
    receipt && receipt.status === 1,
    "Omröstningen kunde inte bekräftas.",
  );

  console.log("Omröstningen har skapats.");
} else {
  console.log("Omröstningen finns redan.");
}

poll = await contract.getPoll(pollId);

assert.equal(poll.title, title);
assert.deepEqual([...poll.options], options);

console.log("Omröstnings-ID:", pollId.toString());
console.log("Fråga:", poll.title);
console.log("Alternativ:", [...poll.options].join(", "));

console.log(
  "Start:",
  new Date(Number(poll.startTime) * 1000).toLocaleString("sv-SE"),
);

console.log(
  "Slut:",
  new Date(Number(poll.endTime) * 1000).toLocaleString("sv-SE"),
);

const currentBlock = await ethers.provider.getBlock("latest");

assert.ok(currentBlock);

assert.ok(
  BigInt(currentBlock.timestamp) < poll.endTime,
  "Omröstningen har redan avslutats.",
);

for (const member of boardMembers) {
  const eligible = await contract.isVoterEligible(
    pollId,
    member.address,
  );

  if (eligible) {
    console.log(member.role, "har redan rösträtt.");
    continue;
  }

  const estimatedGas =
    await contract.setVoterEligibility.estimateGas(
      pollId,
      member.address,
      true,
    );

  const transaction = await contract.setVoterEligibility(
    pollId,
    member.address,
    true,
    await gasOverrides(estimatedGas),
  );

  console.log(member.role, "Transaktion:", transaction.hash);

  const receipt = await transaction.wait(1, 120000);

  assert.ok(
    receipt && receipt.status === 1,
    `Kunde inte tilldela rösträtt till ${member.role}.`,
  );

  assert.equal(
    await contract.isVoterEligible(pollId, member.address),
    true,
  );

  console.log(member.role, "har fått rösträtt.");
}

let eligibleCount = 0;

for (const member of boardMembers) {
  if (
    await contract.isVoterEligible(pollId, member.address)
  ) {
    eligibleCount++;
  }
}

assert.equal(eligibleCount, 7);

console.log("");
console.log("Styrelseomröstningen är förberedd!");
console.log("Röstberättigade:", eligibleCount, "av 7");

console.log(
  "Återstående saldo:",
  ethers.formatEther(
    await ethers.provider.getBalance(adminAddress),
  ),
  "POL",
);