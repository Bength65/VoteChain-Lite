# VoteChain Lite

VoteChain Lite is a blockchain-based voting prototype for small
associations, developed as a BCU25D course project.

The application demonstrates transparent voting, restricted voter
eligibility, duplicate-vote prevention and publicly verifiable results
on Polygon Amoy.

## Try the demo without a wallet

You can view the results of poll 1 on Polygon Amoy without connecting
a wallet. You need Node.js 22, npm 10 and an internet connection.

Run these commands in Git Bash from the folder where you want to
store the project.

```bash
git clone https://github.com/Bength65/VoteChain-Lite.git
cd VoteChain-Lite
npm ci
node scripts/verify-amoy.mjs

## Technology Stack

- Solidity 0.8.39
- Hardhat 3
- React
- TypeScript
- Ethers.js
- Rabby Wallet and MetaMask
- Playwright
- Polygon Amoy
- Git and GitHub Projects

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

## Implemented Functionality

- Administrator and authorized poll creator roles.
- Creation of polls with multiple voting options.
- Validation of titles, options and timestamps.
- Unique poll identifiers.
- Individual voter allow-lists.
- Administration of voter eligibility.
- Wallet connection and network validation.
- Voting within a defined time window.
- Prevention of duplicate voting per wallet and poll.
- Transaction approval and confirmation feedback.
- Public voting results with automatic updates.
- Links to PolygonScan.
- Security and privacy information.

## Smart Contract Deployment

The optimized contract was successfully deployed to Polygon Amoy.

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

## Installation

The project was tested with Node.js 22 and npm 10.

Clone the repository and open its root directory.

Install the smart contract dependencies:

```bash
npm ci
```

Install the frontend dependencies:

```bash
cd frontend
npm ci
```

Create a local frontend configuration:

```bash
cp .env.example .env.local
```

The configuration uses the final deployed contract on Polygon Amoy.

## Start the Application

From the frontend directory:

```bash
npm run dev
```

Open the application at:

http://localhost:5173/

## User Guide

### Configure the wallet

Install Rabby Wallet or MetaMask.

Add Polygon Amoy using the following network settings:

| Setting         | Value                                         |
| --------------- | --------------------------------------------- |
| Network name    | Polygon Amoy                                  |
| RPC URL         | `https://polygon-amoy-bor-rpc.publicnode.com` |
| Chain ID        | 80002                                         |
| Currency symbol | POL                                           |
| Block explorer  | `https://amoy.polygonscan.com`                |

Eligible test wallets require sufficient test POL to submit
voting transactions.

### Cast a vote

1. Select an eligible test wallet.
2. Click "Anslut plånbok".
3. Confirm the network connection.
4. Enter the poll ID.
5. Click "Hämta omröstning".
6. Select a voting option.
7. Click "Skicka min röst".
8. Approve the transaction in the wallet.
9. Wait for blockchain confirmation.

A wallet can cast one vote per poll.

The poll must be open and the wallet must have been granted
eligibility by the administrator.

### View public results

1. Locate "Publika omröstningsresultat".
2. Enter the poll ID.
3. Click "Visa resultat".

Results can be viewed without a connected wallet.

The application displays vote totals, percentages, poll status
and automatic result updates.

## Board Demonstration

The seven-wallet demonstration was completed on Polygon Amoy
using seven fictional board roles and a separate administrator.

Poll ID: 1

Question:

Ska klubben arrangera en gemensam vårträff?

| Option | Votes | Percentage |
| ------ | ----: | ---------: |
| Ja     |     5 |      71.4% |
| Nej    |     2 |      28.6% |
| Total  |     7 |       100% |

The demonstration verified:

- Voter eligibility.
- Successful voting transactions.
- Public result updates.
- Duplicate-vote prevention in the frontend.
- Blockchain confirmation and transaction inspection.

The historical demonstration results remain available after
the voting period ends.

## Verify the Amoy Deployment

From the repository root:

```bash
node scripts/verify-amoy.mjs
```

This script verifies the deployed contract, deployment receipt
and recorded demonstration results using public blockchain data.

It requires no private key.

## Deploy a New Contract

The repository includes an administrator deployment script.

Compile the optimized contract:

```bash
npx hardhat compile --build-profile production
```

Enter the private key of a dedicated administrator test wallet:

```bash
read -r -s -p "Administrator private key: " AMOY_PRIVATE_KEY
```

Deploy the contract:

```bash
printf '\n'
export AMOY_PRIVATE_KEY
export AMOY_RPC_URL='https://polygon-amoy-bor-rpc.publicnode.com'

npx hardhat run scripts/deploy-optimized-votechain.ts \
  --build-profile production --network amoy

unset AMOY_PRIVATE_KEY AMOY_RPC_URL
```

A new deployment generates a new contract address.

Update the frontend configuration and the contract address,
administrator address and voter addresses in the demonstration
setup script when preparing a new deployment.

The existing demonstration can be inspected using the deployed
contract address provided above.

## Automated Testing

### Smart contract tests

From the repository root:

```bash
npx hardhat test
```

Previously verified results:

- 3 Solidity tests passed.
- 36 Mocha tests passed.
- 39 smart contract project tests passed.

The tests cover administrative permissions, invalid poll data,
voter eligibility, time boundaries, invalid votes and duplicate
voting prevention.

### Frontend tests

Compile the smart contract before running the browser tests.

```bash
npx hardhat compile
cd frontend
npx playwright install chromium
npm run build
npm run lint
npx playwright test
```

Previously verified results:

- 5 Playwright tests passed.
- Production build successful.
- ESLint completed without errors.

## Test Coverage

The Hardhat coverage report recorded:

| Measurement        | VoteChainLite.sol |
| ------------------ | ----------------: |
| Statement coverage |      100% (77/77) |
| Line coverage      |      100% (77/77) |

Branch and function coverage were not measured by the report.

## Gas Optimization

The Solidity optimizer is enabled in the production build profile
with 200 runs.

| Measurement            | Unoptimized |   Optimized |
| ---------------------- | ----------: | ----------: |
| Deployment gas         |   1,839,876 |   1,006,856 |
| Bytecode size          | 8,218 bytes | 4,315 bytes |
| Average createPoll gas |     168,427 |     166,461 |
| Average vote gas       |      78,472 |      77,676 |

The measured deployment gas reduction was approximately 45.3%.

## Security and Privacy

The prototype uses fictional board roles and dedicated test wallets.

Wallet addresses can be personal data when they are linked to
identifiable individuals. Voting transactions and individual vote
choices are publicly visible on Polygon Amoy.

Private keys are supplied through environment variables.

The frontend uses public Vite configuration variables for network
and contract settings.

The security review included dependency audits, administrative
permissions, voter eligibility and duplicate-vote prevention.

Frontend and production dependency audits reported zero vulnerabilities
during the VC-18 review.

Remaining development dependency findings are documented in
[SECURITY.md](SECURITY.md).

## Known Limitations and Future Development

- Real-world membership and identity verification.
- Assessment of allow-list handling for 860 members.
- Secret or anonymous voting.
- Administrator key recovery and role transfer.
- Independent security assessment.
- Further data protection assessment before real-world use.

The current implementation is a course prototype operating on
a public test network.

## Project Status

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

## Development Approach

The project follows an iterative development process using sprints,
GitHub Issues, automated tests and version control.
