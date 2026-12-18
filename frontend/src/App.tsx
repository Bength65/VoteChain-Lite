import { useEffect, useState } from 'react';
import {
  BrowserProvider,
  Contract,
  isAddress,
  type Eip1193Provider,
} from 'ethers';

import './App.css';

// Uppgifterna hämtas från .env.local.
const CHAIN_ID = BigInt(import.meta.env.VITE_CHAIN_ID ?? '80002');
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS ?? '';

// ABI beskriver de funktioner frontend behöver anropa.
const ABI = [
  'function getPoll(uint256 pollId) view returns (tuple(string title, string[] options, uint256 startTime, uint256 endTime))',
  'function isVoterEligible(uint256 pollId, address voter) view returns (bool)',
  'function hasVoted(uint256 pollId, address voter) view returns (bool)',
  'function vote(uint256 pollId, uint256 optionIndex)',
];

// Beskriver hur omröstningens data ser ut i TypeScript.
type Poll = {
  title: string;
  options: string[];
  startTime: bigint;
  endTime: bigint;
};

type WalletProvider = Eip1193Provider & {
  on?: (event: string, handler: () => void) => void;
  removeListener?: (event: string, handler: () => void) => void;
};

function getWallet() {
  return (window as Window & { ethereum?: WalletProvider }).ethereum;
}

function formatDate(timestamp: bigint) {
  return new Date(Number(timestamp) * 1000).toLocaleString('sv-SE');
}

export default function App() {
  // React sparar informationen som används på sidan.
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState('Ingen plånbok ansluten.');
  const [poll, setPoll] = useState<Poll | null>(null);
  const [pollIdInput, setPollIdInput] = useState('1');
  const [loadedPollId, setLoadedPollId] = useState<bigint | null>(null);

  const [eligible, setEligible] = useState(false);
  const [alreadyVoted, setAlreadyVoted] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const [busy, setBusy] = useState(false);

  // Rensa gammal information om användaren byter konto eller nätverk.
  useEffect(() => {
    const wallet = getWallet();

    function resetConnection() {
      setAddress('');
      setPoll(null);
      setLoadedPollId(null);
      setSelectedOption(null);
      setEligible(false);
      setAlreadyVoted(false);
      setPollOpen(false);
      setStatus('Plånboken eller nätverket ändrades. Anslut igen.');
    }

    wallet?.on?.('accountsChanged', resetConnection);
    wallet?.on?.('chainChanged', resetConnection);

    return () => {
      wallet?.removeListener?.('accountsChanged', resetConnection);
      wallet?.removeListener?.('chainChanged', resetConnection);
    };
  }, []);

  // Anslut till användarens plånbok och kontrollera nätverket.
  async function connectWallet() {
    const ethereum = getWallet();

    if (!ethereum) {
      setStatus('Installera eller aktivera MetaMask eller Rabby.');
      return;
    }

    setBusy(true);
    setPoll(null);
    setLoadedPollId(null);
    setSelectedOption(null);
    setAddress('');

    try {
      const expectedChain = `0x${CHAIN_ID.toString(16)}`;
      const currentChain = await ethereum.request({
        method: 'eth_chainId',
      });

      // Be plånboken byta till rätt nätverk om det behövs.
      if (currentChain !== expectedChain) {
        await ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: expectedChain }],
        });
      }

      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();

      const { chainId } = await provider.getNetwork();

      if (chainId !== CHAIN_ID) {
        throw new Error('Fel nätverk.');
      }

      const walletAddress = await signer.getAddress();

      setAddress(walletAddress);
      setStatus('Plånboken är ansluten.');
    } catch (error) {
      console.error(error);
      setStatus('Kontrollera plånboken och välj rätt nätverk.');
    } finally {
      setBusy(false);
    }
  }

  // Hämtar en omröstning och väljarens status från kontraktet.
  async function loadPoll() {
    const ethereum = getWallet();

    if (!ethereum || !address) {
      setStatus('Anslut din plånbok först.');
      return;
    }

    if (!isAddress(CONTRACT_ADDRESS)) {
      setStatus('Kontrollera kontraktsadressen i .env.local.');
      return;
    }

    if (!/^[1-9]\d*$/.test(pollIdInput)) {
      setStatus('Ange ett giltigt omröstnings-ID.');
      return;
    }

    setBusy(true);
    setPoll(null);
    setLoadedPollId(null);
    setSelectedOption(null);

    try {
      const provider = new BrowserProvider(ethereum);

      if ((await provider.getNetwork()).chainId !== CHAIN_ID) {
        throw new Error('Fel nätverk.');
      }

      const signer = await provider.getSigner();
      const currentAddress = await signer.getAddress();

      if (currentAddress.toLowerCase() !== address.toLowerCase()) {
        throw new Error('Kontot har ändrats.');
      }

      // Kontrollera att det faktiskt finns ett kontrakt på adressen.
      if ((await provider.getCode(CONTRACT_ADDRESS)) === '0x') {
        throw new Error('Kontraktet hittades inte.');
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, provider);

      const pollId = BigInt(pollIdInput);
      const data = await contract.getPoll(pollId);

      // Ett tomt objekt betyder att omröstningen saknas.
      if (!data.title || data.options.length < 2) {
        throw new Error('Omröstningen finns inte.');
      }

      const block = await provider.getBlock('latest');

      if (!block) {
        throw new Error('Kunde inte läsa blockkedjans tid.');
      }

      const now = BigInt(block.timestamp);

      const voterEligible = await contract.isVoterEligible(pollId, address);

      const voterHasVoted = await contract.hasVoted(pollId, address);

      // Spara informationen så att React kan visa den.
      setPoll({
        title: data.title,
        options: [...data.options],
        startTime: data.startTime,
        endTime: data.endTime,
      });

      setLoadedPollId(pollId);
      setEligible(voterEligible);
      setAlreadyVoted(voterHasVoted);

      setPollOpen(now >= data.startTime && now < data.endTime);

      setStatus('Omröstningen har hämtats.');
    } catch (error) {
      console.error(error);
      setStatus(
        'Kunde inte hämta omröstningen. Kontrollera ID, nätverk och kontrakt.',
      );
    } finally {
      setBusy(false);
    }
  }

  // Skickar användarens val till det smarta kontraktet.
  async function submitVote() {
    const ethereum = getWallet();

    if (
      !ethereum ||
      !poll ||
      loadedPollId === null ||
      selectedOption === null ||
      !eligible ||
      alreadyVoted ||
      !pollOpen
    ) {
      return;
    }

    setBusy(true);

    try {
      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();

      // Kontrollera nätverket och plånboken på nytt innan rösten skickas.
      if ((await provider.getNetwork()).chainId !== CHAIN_ID) {
        throw new Error('Fel nätverk.');
      }

      if ((await signer.getAddress()).toLowerCase() !== address.toLowerCase()) {
        throw new Error('Plånboksadressen har ändrats.');
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, signer);

      setStatus('Godkänn rösten i din plånbok.');

      const transaction = await contract.vote(loadedPollId, selectedOption);

      setStatus('Väntar på bekräftelse från blockkedjan.');

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Transaktionen bekräftades inte.');
      }

      // Läs tillbaka röstarens status från kontraktet.
      const confirmed = await contract.hasVoted(loadedPollId, address);

      setAlreadyVoted(confirmed);
      setStatus(
        confirmed
          ? 'Din röst har registrerats!'
          : 'Transaktionen bekräftades, men röststatusen kunde inte verifieras.',
      );
    } catch (error) {
      console.error(error);
      setStatus(
        'Rösten kunde inte registreras. Hämta omröstningen igen för att kontrollera status.',
      );
    } finally {
      setBusy(false);
    }
  }

  // Avgör när medlemmen får använda röstknappen.
  const canVote =
    pollOpen && eligible && !alreadyVoted && selectedOption !== null && !busy;

  return (
    <main className='votechain'>
      <header className='page-header'>
        <h1>VoteChain Lite</h1>
        <p>Digital röstning för föreningar</p>
      </header>

      <section className='panel'>
        <h2>Din plånbok</h2>

        <button type='button' onClick={connectWallet} disabled={busy}>
          Anslut plånbok
        </button>

        {address && <p className='wallet-address'>{address}</p>}

        <p className='network'>
          Nätverk: {CHAIN_ID === 31337n ? 'Hardhat Local' : 'Polygon Amoy'}
        </p>
      </section>

      <section className='panel'>
        <h2>Hitta omröstning</h2>

        <label htmlFor='poll-id'>Omröstnings-ID</label>

        <div className='poll-search'>
          <input
            id='poll-id'
            type='text'
            inputMode='numeric'
            value={pollIdInput}
            disabled={busy}
            onChange={(event) => {
              setPollIdInput(event.target.value);
              setPoll(null);
              setSelectedOption(null);
            }}
          />

          <button type='button' onClick={loadPoll} disabled={!address || busy}>
            Hämta omröstning
          </button>
        </div>
      </section>

      {poll && (
        <section className='panel poll-panel'>
          <h2>{poll.title}</h2>

          <p>Start: {formatDate(poll.startTime)}</p>
          <p>Slut: {formatDate(poll.endTime)}</p>

          <div className='poll-status'>
            <span>{pollOpen ? 'Öppen' : 'Stängd eller ej startad'}</span>
            <span>{eligible ? 'Röstberättigad' : 'Saknar rösträtt'}</span>
            {alreadyVoted && <span>Du har redan röstat</span>}
          </div>

          <fieldset disabled={busy || alreadyVoted || !eligible || !pollOpen}>
            <legend>Välj svarsalternativ</legend>

            {poll.options.map((option, index) => (
              <label className='vote-option' key={index}>
                <input
                  type='radio'
                  name='vote-option'
                  checked={selectedOption === index}
                  onChange={() => setSelectedOption(index)}
                />

                {option}
              </label>
            ))}
          </fieldset>

          <button type='button' onClick={submitVote} disabled={!canVote}>
            Skicka min röst
          </button>
        </section>
      )}

      <p className='status-message' role='status'>
        {status}
      </p>
    </main>
  );
}
