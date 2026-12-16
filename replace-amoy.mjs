import { JsonRpcProvider, Wallet, parseUnits } from "ethers";

const rpc = new JsonRpcProvider("https://polygon-amoy-bor-rpc.publicnode.com");
const hash = "0x0e5e9bbf2c9428b66ce38b8957103508068671f90a2c58ffe8cab5962f07c56b";
const wallet = new Wallet(process.env.AMOY_PRIVATE_KEY, rpc);
const original = await rpc.getTransaction(hash);

if ((await rpc.getNetwork()).chainId !== 80002n) {
  throw new Error("Fel nätverk");
}
if (!original || original.blockNumber !== null || original.to !== null) {
  throw new Error("Originalet kunde inte verifieras som väntande driftsättning");
}
if (original.from.toLowerCase() !== wallet.address.toLowerCase()) {
  throw new Error("Nyckeln hör inte till originalets avsändare");
}
if ((await rpc.getTransactionCount(wallet.address, "latest")) !== original.nonce) {
  throw new Error("Originalets nonce är inte nästa lediga nonce på kedjan");
}

const maxFeePerGas = parseUnits("70", "gwei");
if ((await rpc.getBalance(wallet.address)) < original.gasLimit * maxFeePerGas + original.value) {
  throw new Error("Saldot täcker inte maxavgiften");
}

const replacement = await wallet.sendTransaction({
  type: 2,
  nonce: original.nonce,
  data: original.data,
  value: original.value,
  gasLimit: original.gasLimit,
  maxFeePerGas,
  maxPriorityFeePerGas: parseUnits("40", "gwei"),
});

console.log("Ny transaktion:", replacement.hash);