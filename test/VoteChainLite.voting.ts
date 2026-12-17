import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

// Skapar en testomröstning med två röstberättigade väljare.
async function deployWithPoll() {
  const [admin, voter, secondVoter, outsider] =
    await ethers.getSigners();

  const contract = await ethers.deployContract(
    "VoteChainLite",
    [],
    admin,
  );

  await contract.waitForDeployment();

  // Hämta blockkedjans aktuella tid.
  const block = await ethers.provider.getBlock("latest");

  if (!block) {
    throw new Error("Kunde inte läsa senaste blocket");
  }

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;

  // Skapa omröstning 1 med alternativen Ja och Nej.
  await (
    await contract.createPoll(
      "Ska vi ordna en vårträff?",
      ["Ja", "Nej"],
      startTime,
      endTime,
    )
  ).wait();

  // Administratören ger de två väljarna rösträtt.
  await (
    await contract.setVoterEligibility(1n, voter.address, true)
  ).wait();

  await (
    await contract.setVoterEligibility(1n, secondVoter.address, true)
  ).wait();

  return {
    contract,
    voter,
    secondVoter,
    outsider,
    startTime,
    endTime,
  };
}

describe("VoteChainLite - röstning", function () {

  it("registrerar giltiga röster på rätt svarsalternativ", async function () {
    const { contract, voter, secondVoter, startTime } =
      await deployWithPoll();

    // Flytta tiden tills omröstningen har öppnat.
    await networkHelpers.time.increaseTo(startTime);

    // Kontrollera att båda alternativen börjar på noll.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);

    // Första väljaren röstar Ja.
    await expect(
      contract.connect(voter).vote(1n, 0n),
    )
      .to.emit(contract, "VoteCast")
      .withArgs(1n, voter.address, 0n);

    // Kontrollera att bara Ja har ökat.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);

    // Andra väljaren röstar Nej.
    await (
      await contract.connect(secondVoter).vote(1n, 1n)
    ).wait();

    // Båda alternativen ska nu ha en röst var.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(1n);
  });

  it("stoppar väljare som saknar rösträtt", async function () {
    const { contract, outsider, startTime } =
      await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime);

    // Outsider finns inte på listan över röstberättigade.
    await expect(
      contract.connect(outsider).vote(1n, 0n),
    ).to.be.revertedWith("Voter not eligible");

    // Ingen röst ska ha sparats.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("avvisar ett ogiltigt svarsalternativ", async function () {
    const { contract, voter, startTime } =
      await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime);

    // Omröstningen har bara index 0 och 1.
    await expect(
      contract.connect(voter).vote(1n, 2n),
    ).to.be.revertedWith("Invalid option index");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("stoppar röster före starttiden", async function () {
    const { contract, voter } =
      await deployWithPoll();

    // Omröstningen har ännu inte öppnat.
    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Poll has not started");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
  });

  it("stoppar röster efter sluttiden", async function () {
    const { contract, voter, endTime } =
      await deployWithPoll();

    // Flytta tiden tills omröstningen har stängt.
    await networkHelpers.time.increaseTo(endTime);

    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Poll has ended");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
  });

  it("avvisar röster på en omröstning som inte finns", async function () {
    const { contract, voter } =
      await deployWithPoll();

    await expect(
      contract.connect(voter).vote(2n, 0n),
    ).to.be.revertedWith("Poll does not exist");
  });

});