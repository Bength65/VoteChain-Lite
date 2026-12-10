import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers } = await network.create();

// Utgå från testkedjans klocka. Omröstningen öppnar om en timme
// och stänger en timme efter att den har öppnat.
async function getPollTimes() {
  const block = await ethers.provider.getBlock("latest");
  if (!block) throw new Error("Kunde inte läsa senaste blocket");

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;
  return { startTime, endTime };
}

describe("VoteChainLite", function () {
  it("låter bara administratören ge och återkalla skaparbehörighet", async function () {
    const [admin, chair, voter] = await ethers.getSigners();

    // Den som driftsätter kontraktet blir administratör.
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    // Samma kontrakt, men anropen görs från olika testkonton.
    const asChair = voteChain.connect(chair);
    const asVoter = voteChain.connect(voter);
    const { startTime, endTime } = await getPollTimes();
    const options = ["Ja", "Nej"];

    // Administratören kan skapa den första omröstningen direkt.
    await (
      await voteChain.createPoll("Administratörens fråga", options, startTime, endTime)
    ).wait();

    // Ordföranden saknar behörighet från början och kan inte ge sig själv den.
    await expect(
      asChair.createPoll("Ordförandens fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");

    await expect(
      asChair.setPollCreator(chair.address, true),
    ).to.be.revertedWith("Only admin");

    // Administratören ger ordföranden rätt att skapa omröstningar.
    await (await voteChain.setPollCreator(chair.address, true)).wait();

    await (
      await asChair.createPoll("Ordförandens fråga", options, startTime, endTime)
    ).wait();

    // Kontrollera att båda frågorna finns kvar med varsitt ID.
    expect((await voteChain.getPoll(1)).title).to.equal("Administratörens fråga");
    expect((await voteChain.getPoll(2)).title).to.equal("Ordförandens fråga");

    await expect(
      asVoter.createPoll("Väljarens fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");

    // Efter återkallelsen ska ordförandens nästa försök stoppas.
    await (await voteChain.setPollCreator(chair.address, false)).wait();

    await expect(
      asChair.createPoll("En ny fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");
  });

  it("avvisar en tom fråga", async function () {
    const [admin] = await ethers.getSigners();
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();
    const { startTime, endTime } = await getPollTimes();

    // Admin har behörighet. Alternativen och tiderna är giltiga.
    // Den tomma frågan ska därför vara skälet till att anropet stoppas.
    await expect(
      voteChain.createPoll("", ["Ja", "Nej"], startTime, endTime),
    ).to.be.revertedWith("Empty title");
  });

  it("kräver minst två svarsalternativ", async function () {
    const [admin] = await ethers.getSigners();
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();
    const { startTime, endTime } = await getPollTimes();
    const title = "Ska vi ordna en vårträff?";

    // Håll frågan och tiderna lika. Ändra bara antalet alternativ.
    await expect(
      voteChain.createPoll(title, [], startTime, endTime),
    ).to.be.revertedWith("At least two options");

    await expect(
      voteChain.createPoll(title, ["Ja"], startTime, endTime),
    ).to.be.revertedWith("At least two options");

    // Exakt två alternativ ska gå igenom.
    const transaction = await voteChain.createPoll(
      title, ["Ja", "Nej"], startTime, endTime,
    );
    await transaction.wait();

    // De avvisade försöken tog inget ID. Läs omröstning 1 och
    // kontrollera att båda alternativen sparades i rätt ordning.
    const poll = await voteChain.getPoll(1);
    expect([...poll.options]).to.deep.equal(["Ja", "Nej"]);
  });

  it("kräver en framtida starttid och en senare sluttid", async function () {
    const [admin] = await ethers.getSigners();
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    const { startTime, endTime } = await getPollTimes();
    const title = "Ska vi ordna en vårträff?";
    const options = ["Ja", "Nej"];

    // startTime ligger en timme framåt. Dra bort två timmar för
    // att få en starttid som ligger en timme bakåt.
    const pastStartTime = startTime - 7200;
    await expect(
      voteChain.createPoll(title, options, pastStartTime, endTime),
    ).to.be.revertedWith("Start time must be in the future");

    // Behåll en giltig starttid så att vi testar just sluttidsregeln.
    await expect(
      voteChain.createPoll(title, options, startTime, startTime - 1),
    ).to.be.revertedWith("End time must be after start time");

    // Samma start- och sluttid ska också avvisas.
    await expect(
      voteChain.createPoll(title, options, startTime, startTime),
    ).to.be.revertedWith("End time must be after start time");

    // Med giltiga tider ska kontraktet skapa omröstningen.
    const transaction = await voteChain.createPoll(
      title, options, startTime, endTime,
    );
    await transaction.wait();

    // Ethers läser uint256 som bigint. Omvandla våra förväntade
    // värden till samma typ innan vi jämför.
    const poll = await voteChain.getPoll(1);
    expect(poll.startTime).to.equal(BigInt(startTime));
    expect(poll.endTime).to.equal(BigInt(endTime));
  });
    it("avvisar ett tomt svarsalternativ", async function () {
    // Driftsätt kontraktet som admin så att vi får skapa omröstningar.
    const [admin] = await ethers.getSigners();
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    // Använd giltiga tider för att isolera kontrollen av alternativen.
    const { startTime, endTime } = await getPollTimes();

    // Listan har två poster och passerar därför antalskontrollen.
    // Den andra posten är tom, så kontraktet ska svara "Empty option".
    await expect(
      voteChain.createPoll("Ska vi ordna en vårträff?", ["Ja", ""], startTime, endTime),
    ).to.be.revertedWith("Empty option");
  });
});