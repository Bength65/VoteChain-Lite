import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("VoteChainLite - behörigheter", function () {
  it("låter bara administratören ge och återkalla skaparbehörighet", async function () {
    const [admin, chair, voter] = await ethers.getSigners();

    // Den som driftsätter kontraktet blir administratör.
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    const asChair = voteChain.connect(chair);
    const asVoter = voteChain.connect(voter);

    // Bestäm tiderna utifrån den lokala kedjans klocka.
    const block = await ethers.provider.getBlock("latest");
    if (!block) throw new Error("Kunde inte läsa senaste blocket");

    const startTime = block.timestamp + 3600;
    const endTime = startTime + 3600;
    const options = ["Ja", "Nej"];

    // Administratören kan skapa den första omröstningen direkt.
    await (
      await voteChain.createPoll("Administratörens fråga", options, startTime, endTime)
    ).wait();

    // Ordföranden saknar behörighet vid start och kan inte ge sig själv den.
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

    // När administratören återkallar behörigheten ska nästa försök stoppas.
    await (await voteChain.setPollCreator(chair.address, false)).wait();

    await expect(
      asChair.createPoll("En ny fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");
  });
});