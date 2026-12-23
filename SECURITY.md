# Säkerhet och integritet – VoteChain Lite

## Projektets omfattning

VoteChain Lite är en prototyp för digitala omröstningar
i föreningar.

Demonstrationen genomförs på Polygon Amoy med sju
testplånböcker och ett separat administratörskonto.

## Implementerade säkerhetsfunktioner

- Behörighetskontroll för administratören.
- Individuell rösträtt per omröstning.
- Skydd mot dubbelröstning.
- Kontroll av start- och sluttider.
- Validering av svarsalternativ.
- Kontroll av nätverk och kontraktsadress.
- Bekräftelse av transaktioner.
- Privata nycklar hanteras utanför källkoden.

## Integritet och GDPR

Prototypen använder fiktiva styrelseroller och testkonton.

Namn, personnummer, medlemsnummer, telefonnummer och
e-postadresser lagras inte av kontraktets särskilda datafält.

Plånboksadresser kan utgöra personuppgifter om de kan
kopplas till identifierbara personer.

Röstval och transaktioner är offentligt tillgängliga
på blockkedjan.

Systemet erbjuder därför öppna omröstningar.

Historiska blockkedjetransaktioner kan inte raderas
genom applikationen.

## Begränsningar

- Systemet verifierar innehav av en plånbok.
- Kopplingen mellan en individ och en plånbok behöver
  hanteras av föreningen.
- Administratörens privata nyckel måste skyddas.
- Administratörsrollen kan inte överföras i nuvarande kontrakt.
- Administratören kan förändra rösträtten under omröstningen.
- Rösterna är offentliga och resultatet visas löpande.
- Testkontona i demonstrationen kontrolleras av samma testare.
- Systemet har inte genomgått en oberoende säkerhetsrevision.

## Testresultat

- 39 godkända Hardhat-tester.
- 5 godkända Playwright-tester.
- 100 procent rad- och satstäckning för VoteChainLite.sol.
- Sju registrerade röster på Polygon Amoy.
- Skydd mot dubbelröstning verifierat.

## Granskning av npm-beroenden

- Frontend: 0 rapporterade sårbarheter.
- Produktionsberoenden: 0 rapporterade sårbarheter.
- Utvecklingsberoenden: 16 tidigare rapporterade sårbarheter.
- WebSocket-paketet ws har uppdaterats till version 8.23.1.

Kvarvarande sårbarheter avser utvecklingsverktygen.
Större versionsbyten behöver kompatibilitetstestas.

Efter uppdateringen passerar samtliga 39 Hardhat-tester
och 5 Playwright-tester. Frontendbygget och ESLint
passerar också utan fel.

## Framtida utveckling

- Utvärdering med 860 röstberättigade adresser.
- Säker hantering av administratörsbehörighet.
- Verifiering av medlemsidentitet.
- Utvärdering av anonyma omröstningar.
- Oberoende säkerhetsgranskning.
- Bedömning av rättslig grund, dataskyddsrisker och
  registrerades rättigheter före användning med verkliga medlemmar.

## Källor

- IMY – Grundläggande principer enligt GDPR:
  https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/grundlaggande-principer/

- EDPB – Guidelines 02/2025 on processing of personal
  data through blockchain technologies:
  https://www.edpb.europa.eu/system/files/2025-04/edpb_guidelines_202502_blockchain_en.pdf
