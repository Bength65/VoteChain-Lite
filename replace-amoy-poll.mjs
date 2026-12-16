import { Interface, JsonRpcProvider, Wallet, formatEther, parseUnits } from "ethers";

const RPC_URL = "https://polygon-amoy-bor-rpc.publicnode.com";
const ORIGINAL_HASH = "0xece722efbc3d427c465de1bf85ac8f534bbfe3e6948b16ef11c0e85cbe57546c";
const CONTRACT_ADDRESS = "0x62e584cf202a730f984cef143c7a64331f9fb154";

const privateKey = process.env.AMOY_PRIVATE_KEY;
if (!privateKey) {
  throw new Error("AMOY_PRIVATE_KEY saknas. Läs in Rabby-testkontots nyckel först.");
}

const provider = new JsonRpcProvider(RPC_URL);
const wallet = new Wallet(privateKey, provider);
const { chainId } = await provider.getNetwork();

if (chainId !== 80002n) {
  throw new Error("RPC-adressen är inte ansluten till Polygon Amoy.");
}

const original = await provider.getTransaction(ORIGINAL_HASH);

if (!original || original.blockNumber !== null) {
  throw new Error("Originalet hittades inte som väntande. Kontrollera PolygonScan.");
}

if (original.to?.toLowerCase() !== CONTRACT_ADDRESS) {
  throw new Error("Originalet går inte till VoteChain Lite-kontraktet.");
}

if (original.from.toLowerCase() !== wallet.address.toLowerCase()) {
  throw new Error("Nyckeln hör inte till kontot som skickade originalet.");
}

const nextNonce = await provider.getTransactionCount(wallet.address, "latest");
if (nextNonce !== original.nonce) {
  throw new Error("Originalets nonce är inte nästa lediga nonce. Kontrollera PolygonScan.");
}

const abi = new Interface([
  "function createPoll(string title, string[] options, uint256 startTime, uint256 endTime)",
]);
const call = abi.parseTransaction({ data: original.data, value: original.value });

if (call?.name !== "createPoll") {
  throw new Error("Originalet är inte ett createPoll-anrop.");
}

const latestBlock = await provider.getBlock("latest");
if (!latestBlock || call.args[2] <= BigInt(latestBlock.timestamp)) {
  throw new Error("Starttiden har passerat eller kunde inte kontrolleras.");
}

const maxFeePerGas = parseUnits("70", "gwei");
const maxPriorityFeePerGas = parseUnits("40", "gwei");
const maxGasCost = original.gasLimit * maxFeePerGas;
const balance = await provider.getBalance(wallet.address);

if (balance < maxGasCost + original.value) {
  throw new Error(`Saldot täcker inte maxavgiften på ${formatEther(maxGasCost)} test-POL.`);
}

const replacement = await wallet.sendTransaction({
  type: 2,
  chainId,
  nonce: original.nonce,
  to: original.to,
  data: original.data,
  value: original.value,
  gasLimit: original.gasLimit,
  maxFeePerGas,
  maxPriorityFeePerGas,
});

console.log("Ny transaktion:", replacement.hash);
console.log("PolygonScan:", `https://amoy.polygonscan.com/tx/${replacement.hash}`);