import { useEffect, useState, type FormEvent } from 'react';
import { Contract, JsonRpcProvider, isAddress } from 'ethers';

const CHAIN_ID = BigInt(import.meta.env.VITE_CHAIN_ID ?? '80002');
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS ?? '';

const RPC_URL =
  import.meta.env.VITE_RPC_URL ??
  (CHAIN_ID === 31337n
    ? 'http://127.0.0.1:8545'
    : 'https://polygon-amoy-bor-rpc.publicnode.com');

const ABI = [
  'function getPoll(uint256 pollId) view returns (tuple(string title, string[] options, uint256 startTime, uint256 endTime))',
  'function getVoteCount(uint256 pollId, uint256 optionIndex) view returns (uint256)',
];

type PollStatus = 'upcoming' | 'active' | 'finished';

type OptionResult = {
  name: string;
  votes: bigint;
};

type PollResult = {
  id: bigint;
  title: string;
  startTime: bigint;
  endTime: bigint;
  status: PollStatus;
  options: OptionResult[];
  totalVotes: bigint;
};

function formatDate(timestamp: bigint) {
  return new Date(Number(timestamp) * 1000).toLocaleString('sv-SE');
}

function getPollStatus(
  now: bigint,
  startTime: bigint,
  endTime: bigint,
): PollStatus {
  if (now < startTime) {
    return 'upcoming';
  }

  if (now >= endTime) {
    return 'finished';
  }

  return 'active';
}

function getPercentage(votes: bigint, totalVotes: bigint) {
  if (totalVotes === 0n) {
    return 0;
  }

  return Number((votes * 1000n + totalVotes / 2n) / totalVotes) / 10;
}

const statusLabels = {
  upcoming: 'Kommande',
  active: 'Pågående',
  finished: 'Avslutad',
};

export default function PollResults() {
  const [pollIdInput, setPollIdInput] = useState('1');

  const [request, setRequest] = useState<{
    id: bigint;
  } | null>(null);

  const [result, setResult] = useState<PollResult | null>(null);

  const [message, setMessage] = useState(
    'Ange omröstningens ID för att visa resultatet.',
  );

  const [loading, setLoading] = useState(false);

  function showResults(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^[1-9]\d*$/.test(pollIdInput)) {
      setRequest(null);
      setResult(null);
      setLoading(false);
      setMessage('Ange ett giltigt omröstnings-ID.');
      return;
    }

    if (!isAddress(CONTRACT_ADDRESS)) {
      setRequest(null);
      setResult(null);
      setLoading(false);
      setMessage('Kontrollera kontraktsadressen i .env.local.');
      return;
    }

    setLoading(true);
    setResult(null);
    setMessage('Hämtar resultat från blockkedjan...');

    setRequest({
      id: BigInt(pollIdInput),
    });
  }

  useEffect(() => {
    if (!request) {
      return;
    }

    const provider = new JsonRpcProvider(RPC_URL);

    const contract = new Contract(CONTRACT_ADDRESS, ABI, provider);

    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function fetchResults() {
      try {
        const { chainId } = await provider.getNetwork();

        if (chainId !== CHAIN_ID) {
          throw new Error('Resultatvyn är ansluten till fel nätverk.');
        }

        const block = await provider.getBlock('latest');

        if (!block) {
          throw new Error('Kunde inte läsa senaste blocket.');
        }

        const code = await provider.getCode(CONTRACT_ADDRESS, block.number);

        if (code === '0x') {
          throw new Error('Kontraktet hittades inte.');
        }

        const poll = await contract.getPoll(request!.id, {
          blockTag: block.number,
        });

        if (!poll.title || poll.options.length < 2) {
          throw new Error('Omröstningen finns inte.');
        }

        const options: string[] = [...poll.options];

        const counts: bigint[] = await Promise.all(
          options.map((_, index) =>
            contract.getVoteCount(request!.id, index, {
              blockTag: block.number,
            }),
          ),
        );

        const totalVotes = counts.reduce((sum, count) => sum + count, 0n);

        const status = getPollStatus(
          BigInt(block.timestamp),
          poll.startTime,
          poll.endTime,
        );

        if (!active) {
          return;
        }

        setResult({
          id: request!.id,
          title: poll.title,
          startTime: poll.startTime,
          endTime: poll.endTime,
          status,
          options: options.map((name, index) => ({
            name,
            votes: counts[index],
          })),
          totalVotes,
        });

        setMessage('Resultatet är uppdaterat.');
      } catch (error) {
        console.error(error);

        if (active) {
          setResult(null);

          setMessage(
            error instanceof Error
              ? error.message
              : 'Kunde inte hämta resultatet.',
          );
        }
      } finally {
        if (active) {
          setLoading(false);

          timer = setTimeout(fetchResults, 10000);
        }
      }
    }

    void fetchResults();

    return () => {
      active = false;
      clearTimeout(timer);
      provider.destroy();
    };
  }, [request]);

  return (
    <section className='panel results-panel'>
      <h2>Publika omröstningsresultat</h2>

      <p className='results-description'>
        Följ resultatet direkt från blockkedjan.
      </p>

      <form onSubmit={showResults}>
        <label htmlFor='results-poll-id'>Omröstnings-ID</label>

        <div className='poll-search'>
          <input
            id='results-poll-id'
            type='text'
            inputMode='numeric'
            value={pollIdInput}
            onChange={(event) => setPollIdInput(event.target.value)}
          />

          <button type='submit' disabled={loading}>
            {loading ? 'Hämtar...' : 'Visa resultat'}
          </button>
        </div>
      </form>

      {result && (
        <div className='results-content'>
          <h3>{result.title}</h3>

          <span className={`result-status ${result.status}`}>
            {statusLabels[result.status]}
          </span>

          <p>Start: {formatDate(result.startTime)}</p>
          <p>Slut: {formatDate(result.endTime)}</p>

          <div className='total-votes'>
            <span>Totalt antal röster</span>

            <strong>{result.totalVotes.toString()}</strong>
          </div>

          {result.options.map((option, index) => {
            const percentage = getPercentage(option.votes, result.totalVotes);

            return (
              <div className='result-option' key={index}>
                <div className='result-option-heading'>
                  <strong>{option.name}</strong>

                  <span>
                    {option.votes.toString()} röster ·{' '}
                    {percentage.toLocaleString('sv-SE', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    %
                  </span>
                </div>

                <div className='result-bar' aria-hidden='true'>
                  <div
                    className='result-bar-fill'
                    style={{
                      width: `${percentage}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}

          {result.totalVotes === 0n && (
            <p className='results-description'>
              Inga röster har registrerats ännu.
            </p>
          )}

          <p className='results-refresh'>
            Uppdateras automatiskt var tionde sekund.
          </p>
        </div>
      )}

      <p className='results-message' role='status'>
        {message}
      </p>
    </section>
  );
}
