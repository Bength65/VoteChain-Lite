import { network } from "hardhat";

// Ansluter Hardhat till det valda nätverket.
const { ethers } = await network.create();

// Hämtar administratörens plånbok från Hardhats konfiguration.
const [admin] = await ethers.getSigners();

const adminAddress = await admin.getAddress();
const currentNetwork = await ethers.provider.getNetwork();

// Säkerställer att kontraktet deployas på Polygon Amoy.
if (currentNetwork.chainId !== 80002n) {
  throw new Error("Fel nätverk. Polygon Amoy krävs.");
}

console.log("Nätverks-ID:", currentNetwork.chainId.toString());
console.log("Administratör:", adminAddress);

// Hämtar administratörens saldo.
const balance = await ethers.provider.getBalance(adminAddress);

console.log("Saldo:", ethers.formatEther(balance), "POL");

// Hämtar aktuella gasavgifter från nätverket.
const latestBlock = await ethers.provider.getBlock("latest");
const feeData = await ethers.provider.getFeeData();

if (latestBlock?.baseFeePerGas == null) {
  throw new Error("Kunde inte läsa nätverkets gaspris.");
}

// Använder minst 40 Gwei som prioritetsavgift.
const minimumPriorityFee = ethers.parseUnits("40", "gwei");

const priorityFee =
  feeData.maxPriorityFeePerGas !== null &&
  feeData.maxPriorityFeePerGas > minimumPriorityFee
    ? feeData.maxPriorityFeePerGas
    : minimumPriorityFee;

// Beräknar ett avgiftstak utifrån nätverkets aktuella grundavgift.
const maxFee =
  latestBlock.baseFeePerGas * 2n + priorityFee;

console.log(
  "Maxavgift:",
  ethers.formatUnits(maxFee, "gwei"),
  "Gwei"
);

// Hämtar det kompilerade smarta kontraktet.
const factory = await ethers.getContractFactory(
  "VoteChainLite",
  admin
);

// Beräknar hur mycket gas driftsättningen behöver.
const deploymentRequest = await factory.getDeployTransaction();

const estimatedGas = await ethers.provider.estimateGas({
  ...deploymentRequest,
  from: adminAddress,
});

// Lägger till 20 procent marginal.
const gasLimit = (estimatedGas * 120n + 99n) / 100n;

// Beräknar den högsta möjliga avgiften.
const maxCost = gasLimit * maxFee;

console.log("Beräknad gas:", estimatedGas.toString());
console.log("Gasgräns:", gasLimit.toString());
console.log("Maxkostnad:", ethers.formatEther(maxCost), "POL");

// Stoppar driftsättningen om saldot är för lågt.
if (balance < maxCost) {
  throw new Error("Otillräckligt saldo för driftsättning.");
}

// Deployar kontraktet på Polygon Amoy.
const contract = await factory.deploy({
  gasLimit,
  maxFeePerGas: maxFee,
  maxPriorityFeePerGas: priorityFee,
});

// Hämtar transaktionen.
const transaction = contract.deploymentTransaction();

if (!transaction) {
  throw new Error("Kunde inte läsa deploytransaktionen.");
}

console.log("Transaktion:", transaction.hash);

console.log(
  "PolygonScan:",
  `https://amoy.polygonscan.com/tx/${transaction.hash}`
);

console.log("Väntar på bekräftelse...");

// Väntar högst två minuter på bekräftelse.
const receipt = await transaction.wait(1, 120000);

if (!receipt || receipt.status !== 1) {
  throw new Error("Driftsättningen kunde inte bekräftas.");
}

// Hämtar adressen till det nya kontraktet.
const contractAddress = await contract.getAddress();

console.log("Kontraktet är driftsatt!");
console.log("Kontraktsadress:", contractAddress);
console.log("Förbrukad gas:", receipt.gasUsed.toString());

console.log(
  "Verklig kostnad:",
  ethers.formatEther(receipt.fee),
  "POL"
);