import { useState } from 'react';
import { BrowserProvider, type Eip1193Provider } from 'ethers';

// Ethers returnerar nätverks-ID som bigint. Det är därför vi skriver n.
const AMOY_CHAIN_ID = 80002n;

export default function App() {
  // React uppdaterar texten på sidan när vi anropar setStatus.
  const [status, setStatus] = useState('Ingen plånbok ansluten.');
  const [connecting, setConnecting] = useState(false);

  async function connectWallet() {
    // MetaMask gör sin anslutning tillgänglig via window.ethereum.
    // Frågetecknet i typen betyder att egenskapen kan saknas.
    const { ethereum } = window as Window & { ethereum?: Eip1193Provider };

    if (!ethereum) {
      setStatus('Öppna sidan i webbläsaren där du har MetaMask.');
      return;
    }

    setConnecting(true);
    setStatus('Ansluter till plånboken …');

    try {
      // Läs vilket nätverk MetaMask använder för webbplatsen just nu.
      // MetaMask svarar i hexformat, exempelvis "0x1" för Ethereum.
      const currentChainId = await ethereum.request({ method: 'eth_chainId' });

      // toString(16) skriver talet i hexformat. Med prefixet 0x
      // blir Amoys ID 80002 till "0x13882".
      const amoyChainIdHex = `0x${AMOY_CHAIN_ID.toString(16)}`;

      if (currentChainId !== amoyChainIdHex) {
        setStatus('Godkänn bytet till Polygon Amoy i MetaMask.');

        // Be MetaMask byta nätverk och vänta på svaret innan vi fortsätter.
        await ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: amoyChainIdHex }],
        });
      }

      // Skapa Ethers-anslutningen efter ett eventuellt nätverksbyte.
      const provider = new BrowserProvider(ethereum);

      // getSigner hämtar kontot som webbplatsen får använda.
      // Första gången kan MetaMask be dig godkänna anslutningen.
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const { chainId } = await provider.getNetwork();

      // Kontrollera nätverket igen innan vi visar att anslutningen lyckades.
      if (chainId !== AMOY_CHAIN_ID) {
        setStatus(
          `Nätverks-ID ${chainId}. Välj Polygon Amoy i MetaMask och klicka igen.`,
        );
        return;
      }

      setStatus(`Ansluten till Polygon Amoy (${chainId}). Konto: ${address}`);
    } catch (error) {
      // Hit kommer vi till exempel om nätverksbytet eller anslutningen avbryts.
      console.error('Plånboksanslutningen misslyckades', error);
      setStatus('Kunde inte ansluta. Kontrollera MetaMask och försök igen.');
    } finally {
      // Gör knappen klickbar igen även om något gick fel.
      setConnecting(false);
    }
  }

  return (
    <main>
      <h1>VoteChain Lite</h1>
      <button type='button' onClick={connectWallet} disabled={connecting}>
        {connecting ? 'Ansluter …' : 'Anslut MetaMask'}
      </button>
      <p role='status'>{status}</p>
    </main>
  );
}
