import { useEffect, useRef, useState } from 'react';
import {
  BrowserProvider,
  Contract,
  isAddress,
  isError,
  type Eip1193Provider,
} from 'ethers';

import './App.css';
import PollResults from './PollResults';

const CHAIN_ID = BigInt(import.meta.env.VITE_CHAIN_ID ?? '80002');
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS ?? '';

const ABI = [
  'function getPoll(uint256 pollId) view returns (tuple(string title, string[] options, uint256 startTime, uint256 endTime))',
  'function isVoterEligible(uint256 pollId, address voter) view returns (bool)',
  'function hasVoted(uint256 pollId, address voter) view returns (bool)',
  'function vote(uint256 pollId, uint256 optionIndex)',
];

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

type TransactionState =
  | 'idle'
  | 'approval'
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'error';

type SubmittedVote = {
  hash: string;
  pollId: bigint;
  voter: string;
};

function getWallet() {
  return (window as Window & { ethereum?: WalletProvider }).ethereum;
}

function formatDate(timestamp: bigint) {
  return new Date(Number(timestamp) * 1000).toLocaleString('sv-SE');
}

function getErrorMessage(error: unknown): string {
  if (isError(error, 'ACTION_REJECTED')) {
    return 'Du avbröt transaktionen i plånboken.';
  }

  if (isError(error, 'INSUFFICIENT_FUNDS')) {
    return 'Du har för lite valuta för transaktionsavgiften.';
  }

  if (isError(error, 'TIMEOUT')) {
    return 'Anslutningen tog för lång tid.';
  }

  const message = error instanceof Error ? error.message : String(error);

  if (message.includes('Already voted')) {
    return 'Du har redan röstat i den här omröstningen.';
  }

  if (message.includes('Voter not eligible')) {
    return 'Din plånbok saknar rösträtt.';
  }

  if (message.includes('Poll has not started')) {
    return 'Omröstningen har ännu inte öppnat.';
  }

  if (message.includes('Poll has ended')) {
    return 'Omröstningen har avslutats.';
  }

  if (message.includes('Invalid option index')) {
    return 'Svarsalternativet är ogiltigt.';
  }

  return 'Ett fel uppstod. Kontrollera plånboken och försök igen.';
}

export default function App() {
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

  const [transactionState, setTransactionState] =
    useState<TransactionState>('idle');

  const [submittedVote, setSubmittedVote] = useState<SubmittedVote | null>(
    null,
  );

  const [transactionMessage, setTransactionMessage] = useState('');

  const connectionVersion = useRef(0);

  useEffect(() => {
    const wallet = getWallet();

    function resetConnection() {
      connectionVersion.current++;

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

      if (currentChain !== expectedChain) {
        setStatus('Godkänn nätverksbytet i din plånbok.');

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
      setStatus(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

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

    const version = connectionVersion.current;

    setBusy(true);
    setPoll(null);
    setSelectedOption(null);
    setStatus('Hämtar omröstningen...');

    try {
      const provider = new BrowserProvider(ethereum);

      if ((await provider.getNetwork()).chainId !== CHAIN_ID) {
        throw new Error('Fel nätverk.');
      }

      const signer = await provider.getSigner();

      if ((await signer.getAddress()).toLowerCase() !== address.toLowerCase()) {
        throw new Error('Kontot har ändrats.');
      }

      if ((await provider.getCode(CONTRACT_ADDRESS)) === '0x') {
        throw new Error('Kontraktet hittades inte.');
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, provider);

      const pollId = BigInt(pollIdInput);
      const data = await contract.getPoll(pollId);

      if (!data.title || data.options.length < 2) {
        setStatus('Omröstningen finns inte.');
        return;
      }

      const block = await provider.getBlock('latest');

      if (!block) {
        throw new Error('Kunde inte läsa blockkedjans tid.');
      }

      const voterEligible = await contract.isVoterEligible(pollId, address);

      const voterHasVoted = await contract.hasVoted(pollId, address);

      if (version !== connectionVersion.current) {
        return;
      }

      setPoll({
        title: data.title,
        options: [...data.options],
        startTime: data.startTime,
        endTime: data.endTime,
      });

      setLoadedPollId(pollId);
      setEligible(voterEligible);
      setAlreadyVoted(voterHasVoted);

      const now = BigInt(block.timestamp);

      setPollOpen(now >= data.startTime && now < data.endTime);

      setStatus('Omröstningen har hämtats.');
    } catch (error) {
      console.error(error);

      if (version === connectionVersion.current) {
        setStatus(getErrorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitVote() {
    const ethereum = getWallet();

    if (
      !ethereum ||
      !poll ||
      loadedPollId === null ||
      selectedOption === null ||
      !eligible ||
      alreadyVoted ||
      !pollOpen ||
      busy ||
      transactionState === 'pending'
    ) {
      return;
    }

    const version = connectionVersion.current;
    let sentVote: SubmittedVote | null = null;

    setBusy(true);
    setSubmittedVote(null);
    setTransactionState('approval');
    setTransactionMessage('Godkänn rösten i din plånbok.');

    try {
      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();

      if ((await provider.getNetwork()).chainId !== CHAIN_ID) {
        throw new Error('Fel nätverk.');
      }

      if (
        (await signer.getAddress()).toLowerCase() !== address.toLowerCase() ||
        version !== connectionVersion.current
      ) {
        throw new Error('Plånboksadressen har ändrats.');
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, signer);

      const transaction = await contract.vote(loadedPollId, selectedOption);

      sentVote = {
        hash: transaction.hash,
        pollId: loadedPollId,
        voter: address,
      };

      setSubmittedVote(sentVote);
      setTransactionState('pending');
      setTransactionMessage('Väntar på bekräftelse från blockkedjan.');

      const receipt = await transaction.wait(1, 120000);

      if (!receipt || receipt.status !== 1) {
        setTransactionState('error');
        setTransactionMessage('Transaktionen misslyckades.');
        return;
      }

      setTransactionState('confirmed');
      setTransactionMessage('Din röst har registrerats!');

      if (version === connectionVersion.current) {
        setAlreadyVoted(true);
      }
    } catch (error) {
      console.error(error);

      if (isError(error, 'ACTION_REJECTED')) {
        setTransactionState('cancelled');
        setTransactionMessage('Du avbröt transaktionen.');
        return;
      }

      if (isError(error, 'TRANSACTION_REPLACED') && sentVote) {
        if (error.cancelled) {
          setTransactionState('cancelled');
          setTransactionMessage(
            'Den ursprungliga transaktionen ersattes. Hämta omröstningen igen.',
          );
        } else {
          setSubmittedVote({
            ...sentVote,
            hash: error.replacement.hash,
          });

          setTransactionState('pending');
          setTransactionMessage(
            'Transaktionen ersattes. Kontrollera den nya transaktionen.',
          );
        }

        return;
      }

      if (sentVote) {
        setTransactionState('pending');
        setTransactionMessage(
          'Transaktionens slutliga status är okänd. Kontrollera transaktionen.',
        );
        return;
      }

      setTransactionState('error');
      setTransactionMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function checkTransaction() {
    const ethereum = getWallet();

    if (!ethereum || !submittedVote) {
      return;
    }

    setBusy(true);

    const version = connectionVersion.current;

    try {
      const provider = new BrowserProvider(ethereum);

      if ((await provider.getNetwork()).chainId !== CHAIN_ID) {
        setTransactionMessage('Byt tillbaka till rätt nätverk.');
        return;
      }

      const receipt = await provider.getTransactionReceipt(submittedVote.hash);

      if (!receipt) {
        setTransactionMessage(
          'Transaktionen väntar fortfarande på bekräftelse.',
        );
        return;
      }

      if (receipt.status !== 1) {
        setTransactionState('error');
        setTransactionMessage('Transaktionen misslyckades.');
        return;
      }

      const contract = new Contract(CONTRACT_ADDRESS, ABI, provider);

      const voted = await contract.hasVoted(
        submittedVote.pollId,
        submittedVote.voter,
      );

      if (voted) {
        setTransactionState('confirmed');
        setTransactionMessage('Din röst har registrerats!');

        if (
          version === connectionVersion.current &&
          loadedPollId === submittedVote.pollId &&
          address.toLowerCase() === submittedVote.voter.toLowerCase()
        ) {
          setAlreadyVoted(true);
        }
      } else {
        setTransactionMessage(
          'Transaktionen bekräftades. Röststatusen kunde inte verifieras.',
        );
      }
    } catch (error) {
      console.error(error);
      setTransactionMessage(
        'Kunde inte kontrollera transaktionen. Försök igen.',
      );
    } finally {
      setBusy(false);
    }
  }

  const canVote =
    pollOpen &&
    eligible &&
    !alreadyVoted &&
    selectedOption !== null &&
    transactionState !== 'pending' &&
    !busy;

  const transactionLabels = {
    idle: '',
    approval: 'Väntar på godkännande',
    pending: 'Väntar på bekräftelse',
    confirmed: 'Röst bekräftad',
    cancelled: 'Transaktion avbruten',
    error: 'Transaktionsfel',
  };

  return (
    <main className='votechain'>
      <header className='page-header'>
        <h1>VoteChain Lite</h1>
        <p>Digital röstning för föreningar</p>
      </header>

      <section className='panel' aria-labelledby='privacy-heading'>
        <h2 id='privacy-heading'>Säkerhet och integritet</h2>

        <p>VoteChain Lite är en prototyp för digitala omröstningar.</p>

        <p>
          Din plånboksadress och ditt röstval registreras på blockkedjan.
          Uppgifterna är offentligt tillgängliga och kan inte raderas genom
          VoteChain Lite.
        </p>

        <p>
          <strong>Omröstningen är inte anonym.</strong>
        </p>

        <p>
          Använd endast testkonton och test-POL på Polygon Amoy vid
          demonstration av prototypen.
        </p>
      </section>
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
              setLoadedPollId(null);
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

          <fieldset
            disabled={
              busy ||
              alreadyVoted ||
              !eligible ||
              !pollOpen ||
              transactionState === 'pending'
            }>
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

      {transactionState !== 'idle' && (
        <section
          className={`transaction-panel ${transactionState}`}
          role='status'
          aria-live='polite'>
          <h2>{transactionLabels[transactionState]}</h2>

          {(transactionState === 'approval' ||
            transactionState === 'pending') && (
            <div className='spinner' aria-hidden='true' />
          )}

          <p>{transactionMessage}</p>

          {submittedVote && (
            <div className='transaction-hash'>
              <strong>Transaktions-ID</strong>

              <p>{submittedVote.hash}</p>

              {CHAIN_ID === 80002n && (
                <a
                  href={`https://amoy.polygonscan.com/tx/${submittedVote.hash}`}
                  target='_blank'
                  rel='noreferrer'>
                  Visa på PolygonScan
                </a>
              )}
            </div>
          )}

          {transactionState === 'pending' && submittedVote && (
            <button type='button' onClick={checkTransaction} disabled={busy}>
              Kontrollera transaktionen
            </button>
          )}
        </section>
      )}

      <p className='status-message' role='status'>
        {status}
      </p>

      <PollResults />
    </main>
  );
}
