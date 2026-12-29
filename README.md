# VoteChain Lite

VoteChain Lite is a voting prototype for small associations. I built it
as my BCU25D degree project to explore how a board could restrict voting
to eligible wallets while allowing anyone to check the result.

The interface is in Swedish. The demonstration used seven test wallets
on Polygon Amoy. Votes are public and each eligible address can vote
once per poll.

## Try the demo without a wallet

You need Git, Node.js 22.12 or later in the 22.x series, npm 10 and an internet connection.
Run the commands below in Git Bash. If you already have a copy of the
project, open its root directory and start with `npm ci`.

```bash
git clone https://github.com/Bength65/VoteChain-Lite.git
cd VoteChain-Lite
npm ci
node scripts/verify-amoy.mjs
```

The script checks the network, deployed code, deployment receipt,
question, options and vote counts. It reads public data without a
private key. The expected output includes the following lines.

```text
Ja: 5
Nej: 2
Totalt: 7
```

### View the result in your browser

Continue from the repository root in the same terminal.

```bash
cd frontend
npm ci
cp -n .env.example .env.local
npm run dev
```

Open the URL printed by Vite, usually http://localhost:5173/.
Under **Publika omröstningsresultat**, enter **1** and click **Visa resultat**.
The dashboard shows the poll status, vote counts and percentages.
It refreshes automatically.

The example configuration points to Polygon Amoy. The `-n` flag preserves
an existing `.env.local` file. If you previously used a local blockchain,
check the three settings against [the Amoy example](frontend/.env.example)
and restart Vite.

All seven eligible wallets have already voted in the Amoy demonstration.
To cast a new vote, follow the [local voting guide](#cast-a-vote-locally).

## Board demonstration

I used one administrator wallet and seven voter wallets to simulate a
board vote. I controlled all eight wallets during the demonstration.

| Property            | Value                                        |
| ------------------- | -------------------------------------------- |
| Network             | Polygon Amoy                                 |
| Poll ID             | 1                                            |
| Question            | Ska klubben arrangera en gemensam vårträff?  |
| English translation | Should the club organise a spring gathering? |

| Option    | Votes |    Share |
| --------- | ----: | -------: |
| Ja (Yes)  |     5 |    71.4% |
| Nej (No)  |     2 |    28.6% |
| **Total** | **7** | **100%** |

I checked transaction confirmations, followed the public result updates
and confirmed that the interface disabled voting after a successful vote.
The contract tests also checked that a second vote from the same address
was rejected.

## Architecture

The React frontend communicates with the Solidity smart contract
through Ethers.js.

The user's wallet signs voting transactions. The smart contract
validates eligibility, voting periods and previous votes.

Polls, eligibility, voting state and results are stored on-chain.

```mermaid
flowchart TD
    A[Voter] --> B[React frontend]
    B --> C[Ethers.js]
    C --> D[Rabby or MetaMask]
    D --> E[VoteChainLite smart contract]
    E --> F[Polygon Amoy]
    F --> G[Public voting results]
    G --> B
```

## How voting works

1. The administrator or an authorised poll creator sets the question,
   answer options, start time and end time.
2. The administrator grants voting rights to specific addresses for that poll.
3. The voter connects a wallet, loads the poll and selects an option.
4. The wallet asks the voter to sign the transaction.
5. The contract checks the poll ID, time window, eligibility, previous
   votes and chosen option. A valid vote increases the selected count
   and marks the address as having voted in that poll.
6. The frontend displays the transaction status. Anyone can read the
   results through a public RPC endpoint without connecting a wallet.

Voting opens at the start timestamp and closes at the end timestamp.
The contract uses the timestamp of the block that processes the vote.

## Technology stack

| Component                            | Technology                             |
| ------------------------------------ | -------------------------------------- |
| Smart contract                       | Solidity 0.8.39                        |
| Compilation and contract tests       | Hardhat 3, Solidity, Mocha             |
| Frontend                             | React, TypeScript, Vite                |
| Blockchain access                    | ethers.js, Rabby Wallet or MetaMask    |
| Browser tests                        | Playwright                             |
| Test network                         | Polygon Amoy                           |
| Project planning and version control | Git, GitHub Issues and GitHub Projects |

## Cast a vote locally

This exercise creates a fresh poll on a local Hardhat blockchain.
Both networks use poll ID 1 for different questions. Check the network
and contract address before voting.

Install both sets of dependencies using the quick start above.
Stop the running Vite server with **Ctrl+C** before changing networks.

### 1. Start the local blockchain

In terminal 1, run these commands from the repository root.
Keep this terminal open.

```bash
npx hardhat compile
npx hardhat node --hostname 127.0.0.1 --port 8545
```

### 2. Create the poll and grant voting rights

In terminal 2, open the repository root. Run the first command and
paste the **public address** of a dedicated test wallet when prompted.
Then run the second command.

```bash
read -r -p "Public test wallet address: " VOTER_ADDRESS
node scripts/setup-local-voting.mjs "$VOTER_ADDRESS"
```

The script deploys a new contract, creates poll 1, grants the address
voting rights, sends it 1 local test ETH and advances the local blockchain
to the start of the poll. Copy the contract address printed next to
**Kontraktsadress**.

### 3. Connect the frontend and wallet

In `frontend/.env.local`, replace the three settings with the following
values. Replace the placeholder with the contract address from step 2.

```dotenv
VITE_CHAIN_ID=31337
VITE_RPC_URL=http://127.0.0.1:8545
VITE_CONTRACT_ADDRESS=PASTE_LOCAL_CONTRACT_ADDRESS_HERE
```

Add **Hardhat Local** to Rabby or MetaMask using RPC URL
`http://127.0.0.1:8545`, chain ID `31337` and currency symbol `ETH`.
Select the wallet address used in step 2.

From the repository root in terminal 2, start the frontend.

```bash
cd frontend
npm run dev
```

### 4. Submit and check a vote

1. Open the Vite URL and click **Anslut plånbok**.
2. Confirm that the app shows Hardhat Local and the eligible address.
3. Enter **1** under **Hitta omröstning** and click **Hämta omröstning**.
4. For _Vilken dag passar bäst för nästa möte?_, choose **Lördag** or **Söndag**.
5. Click **Skicka min röst** and approve the transaction in the wallet.
6. Wait for confirmation and check that **Du har redan röstat** appears.
7. Enter **1** under **Publika omröstningsresultat** and click **Visa resultat**.
   A fresh poll should now show one vote for the selected option.

To return to Amoy, restore the values from `frontend/.env.example`
in `frontend/.env.local` and restart Vite. Restarting the local Hardhat
node resets its state. Repeat the local setup after a restart.

## Polygon Amoy deployment

| Property            | Value                                        |
| ------------------- | -------------------------------------------- |
| Network             | Polygon Amoy                                 |
| Chain ID            | 80002                                        |
| Currency            | Test POL                                     |
| Solidity version    | 0.8.39                                       |
| EVM target          | Paris                                        |
| Optimizer           | Enabled                                      |
| Optimizer runs      | 200                                          |
| Contract address    | `0xE5d8cd26E6ee4A47d736526d887509d2d89Ef3Ef` |
| Deployment gas used | 1,007,696                                    |
| Deployment cost     | 0.088207170797139872 POL                     |

[View contract on PolygonScan](https://amoy.polygonscan.com/address/0xE5d8cd26E6ee4A47d736526d887509d2d89Ef3Ef)

[View deployment transaction](https://amoy.polygonscan.com/tx/0x59192950f7a3c45e15b4598d8af3df67f1bd46eb236abfd15d0995cb9c6c12d9)

The deployment details are also available in
[scripts/verify-amoy.mjs](scripts/verify-amoy.mjs).
The script checks the recorded result against the expected counts.
It reads the contract counters directly.

### Deploy a separate test contract

This optional step requires a dedicated test account with enough
Amoy test POL to pay for deployment. From the repository root,
compile the production build.

```bash
npx hardhat compile --build-profile production
```

Run the following command separately in Git Bash. Enter the test
account's private key at the hidden prompt and press Enter.

```bash
read -r -s -p "Amoy test account private key: " AMOY_PRIVATE_KEY
```

Then run the following block.

```bash
printf '\n'
export AMOY_PRIVATE_KEY
export AMOY_RPC_URL='https://polygon-amoy-bor-rpc.publicnode.com'
npx hardhat run scripts/deploy-optimized-votechain.ts --build-profile production --network amoy
unset AMOY_PRIVATE_KEY AMOY_RPC_URL
```

Each deployment has its own contract address, polls and voter lists.
For a new board demonstration, review the contract address, administrator,
voter addresses and poll settings in [the board script](scripts/create-board-demo.ts)
before running it. The script assumes poll ID 1 on a fresh deployment.
Repeat the hidden prompt above for the administrator of the new contract,
then run the following block.

```bash
printf '\n'
export AMOY_PRIVATE_KEY
export AMOY_RPC_URL='https://polygon-amoy-bor-rpc.publicnode.com'
npx hardhat run scripts/create-board-demo.ts --build-profile production --network amoy
unset AMOY_PRIVATE_KEY AMOY_RPC_URL
```

Set `VITE_CONTRACT_ADDRESS` to the new contract
address and restart Vite. Each voter needs sufficient test POL for gas.
The public verification script remains tied to the original demonstration.

## Automated testing

### Contract tests

From the repository root, run the following command.

```bash
npx hardhat test
```

All 39 tests passed in the recorded run. Of these, 34 covered VoteChain
Lite and 5 covered the Counter starter example. The suite included
3 Solidity tests and 36 Mocha tests.

VoteChain Lite tests covered permissions, poll validation, separate
voter lists, revoked eligibility, invalid choices, duplicate votes and
the exact opening and closing times.

### Frontend tests

Start from the repository root with both sets of dependencies installed.
Keep ports 18545 and 5174 available for Playwright.

```bash
npx hardhat compile
cd frontend
npx playwright install chromium
npm run build
npm run lint
npx playwright test
```

The production build and lint checks succeeded. All five Playwright
tests passed. They covered public results, poll status, unknown poll
IDs, wallet connection, cancellation, voting, result updates and
ineligible voters. The tests used a simulated wallet and a local
Hardhat network.

### Test coverage

The Hardhat report for `VoteChainLite.sol` recorded the following results.

| Metric     |         Coverage |
| ---------- | ---------------: |
| Statements |     77/77 (100%) |
| Lines      |     77/77 (100%) |
| Branches   | Unmeasured (0/0) |
| Functions  | Unmeasured (0/0) |

### Gas optimisation

The Solidity optimizer is enabled in the production build profile
with 200 runs.

| Measurement            | Unoptimized |   Optimized |
| ---------------------- | ----------: | ----------: |
| Deployment gas         |   1,839,876 |   1,006,856 |
| Bytecode size          | 8,218 bytes | 4,315 bytes |
| Average createPoll gas |     168,427 |     166,461 |
| Average vote gas       |      78,472 |      77,676 |

The measured deployment gas reduction was approximately 45.3%.

These measurements came from local tests. The Amoy deployment used
1,007,696 gas. The amount paid in POL also depended on the gas price.

## Security and privacy

Votes are public. Anyone who can associate a wallet address with a
person may be able to identify that person's choice. The contract
enforces one vote per eligible address per poll. The association would
need a separate process to verify who controls each address.

The demonstration used fictional board roles and dedicated test wallets.
Keep private keys and recovery phrases out of Git and all `VITE_`
variables. The browser can read those variables.

During VC-18, the frontend audit and the root production dependency
audit reported zero known vulnerabilities. The full root audit also
reported development dependency findings. See [SECURITY.md](SECURITY.md)
for the scope and limitations of the review.

## Limitations and future development

- Assess voter registration and gas usage for 860 member addresses.
- Define a process for verifying membership and replacing lost wallets.
- Review administrator recovery and transfer of authority.
- Investigate secret ballots for decisions that require confidentiality.
- Complete an independent security and data protection assessment
  before using the system with real members.

## Project status

| Task  | Description                            | Status             |
| ----- | -------------------------------------- | ------------------ |
| VC-01 | Repository and project structure       | Completed          |
| VC-02 | Poll model and contract interface      | Completed          |
| VC-03 | Administrator authorization            | Completed          |
| VC-04 | Poll creation and validation           | Completed          |
| VC-05 | Wallet connection                      | Completed          |
| VC-06 | Initial Amoy deployment                | Completed          |
| VC-07 | Voter allow-list                       | Completed          |
| VC-08 | Time-window validation                 | Completed          |
| VC-09 | Vote submission                        | Completed          |
| VC-10 | Duplicate-vote prevention              | Completed          |
| VC-11 | Frontend voting workflow               | Completed          |
| VC-12 | Transaction feedback                   | Completed          |
| VC-13 | Negative-path tests                    | Completed          |
| VC-14 | Public results dashboard               | Completed          |
| VC-15 | Frontend workflow testing              | Completed          |
| VC-16 | Seven-wallet demonstration             | Completed          |
| VC-17 | Assessment of 860 addresses            | Future development |
| VC-18 | Security, privacy and GDPR review      | Completed          |
| VC-19 | Final deployment and documentation     | Completed          |
| VC-20 | Final report and product demonstration | In progress        |

## Development approach

I organised the work into sprints and tracked tasks through GitHub
Issues and GitHub Projects. I tested the contract locally, exercised
the voting workflow in a browser and demonstrated the result on Amoy.
I deferred the 860-address assessment to focus on completing and
verifying the seven-wallet board demonstration.
