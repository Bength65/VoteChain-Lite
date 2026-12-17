# VoteChain Lite

VoteChain Lite is a course project exploring how small associations could conduct transparent polls on a public blockchain.

The prototype is designed to allow an administrator or authorized poll creator to create polls, register eligible wallet addresses, and allow each eligible wallet to cast one vote within a defined time window.

The final demonstration will use seven fictional voter wallets and a separate administrator wallet on Polygon Amoy.

## Technology Stack

- Solidity – smart contracts
- Hardhat – development, compilation and testing
- React and TypeScript – frontend
- Ethers.js – blockchain interaction
- MetaMask and Rabby – wallet interaction and testing
- Polygon Amoy – blockchain testnet
- GitHub Projects – project planning and sprint management

## Project Status

| Task  | Description                               | Status    |
| ----- | ----------------------------------------- | --------- |
| VC-01 | Repository and project structure          | Completed |
| VC-02 | Poll model, events and contract interface | Completed |
| VC-03 | Administrator authorization               | Completed |
| VC-04 | Poll creation and validation              | Completed |
| VC-05 | Wallet connection and Amoy verification   | Completed |
| VC-06 | Initial deployment and poll verification  | Completed |
| VC-07 | Per-poll voter allow-list                 | Completed |
| VC-08 | Start and end timestamp validation        | Completed |
| VC-09 | Vote submission and option validation     | Upcoming  |

## Implemented Functionality

- Administrator and authorized poll creator roles.
- Creation of polls with multiple voting options.
- Validation of poll titles, options and timestamps.
- Unique poll identifiers.
- Individual voter allow-lists for each poll.
- Granting and revoking voter eligibility.
- Validation of polling time windows.
- Wallet connection and network verification.

Vote submission and vote counting are planned for upcoming development tasks.

## Smart Contract Deployment

The initial smart contract version was successfully deployed to Polygon Amoy during VC-06.

- Network: Polygon Amoy
- Chain ID: 80002
- Contract address: `0x62e584cf202a730f984cef143c7a64331f9fb154`

[View contract on PolygonScan](https://amoy.polygonscan.com/address/0x62e584cf202a730f984cef143c7a64331f9fb154)

[Deployment transaction](https://amoy.polygonscan.com/tx/0xa72fff4deacb441eb1188c3f16fa74e3472ec86f575ef7a61d864a203b49d987)

[Test poll transaction](https://amoy.polygonscan.com/tx/0x90cedb2ad40f292258d278ea621716b2e519c5649aef3996c78cee23ced2bbcc)

The deployed contract represents VC-06. Subsequent contract functionality is currently being developed and tested locally.

## Installation

Install project dependencies:

```bash
npm install
```

Compile the smart contract:

```bash
npx hardhat compile
```

Run the automated tests:

```bash
npx hardhat test
```

## Test Results

As of 17 December 2026:

- 3 Solidity tests passed.
- 17 Mocha tests passed.
- 20 tests passed in total.

The tests cover administrator authorization, poll validation, voter eligibility and polling time boundaries.

## Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open the local application at:

http://localhost:5173/

## Security and Privacy

A blockchain wallet address alone does not verify a person's identity. Votes recorded on a public blockchain cannot be treated as secret ballots.

Private keys must be kept outside the repository and supplied through environment variables when required.

The prototype uses test tokens on Polygon Amoy.

## Development Approach

The project follows an iterative development process using sprints, GitHub Issues, automated testing and version control.
