import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

// Skapar två omröstningar och två röstberättigade väljare.
async function deployWithPolls() {
  const [admin, voter, secondVoter] =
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

  // Skapa omröstning 1.
  await (
    await contract.createPoll(
      "Ska vi ordna en vårträff?",
      ["Ja", "Nej"],
      startTime,
      endTime,
    )
  ).wait();

  // Skapa omröstning 2.
  await (
    await contract.createPoll(
      "Ska vi ordna en höstträff?",
      ["Ja", "Nej"],
      startTime,
      endTime,
    )
  ).wait();

  // Ge den första väljaren rösträtt i båda omröstningarna.
  await (
    await contract.setVoterEligibility(1n, voter.address, true)
  ).wait();

  await (
    await contract.setVoterEligibility(2n, voter.address, true)
  ).wait();

  // Ge den andra väljaren rösträtt i omröstning 1.
  await (
    await contract.setVoterEligibility(1n, secondVoter.address, true)
  ).wait();

  // Flytta testkedjans tid tills omröstningarna är öppna.
  await networkHelpers.time.increaseTo(startTime);

  return { contract, voter, secondVoter };
}

describe("VoteChainLite - dubbelröstning", function () {

  it("stoppar en väljare från att rösta två gånger", async function () {
    const { contract, voter } = await deployWithPolls();

    // Väljaren har ännu inte röstat.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    // Väljaren röstar Ja.
    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    // Väljaren är nu registrerad som att den har röstat.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(true);

    // Försök att rösta Ja igen.
    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Already voted");

    // Försök att rösta Nej i samma omröstning.
    await expect(
      contract.connect(voter).vote(1n, 1n),
    ).to.be.revertedWith("Already voted");

    // Bara den ursprungliga Ja-rösten ska vara sparad.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("låter samma plånbok rösta i olika omröstningar", async function () {
    const { contract, voter } = await deployWithPolls();

    // Väljaren röstar i omröstning 1.
    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    // Väljaren har fortfarande inte röstat i omröstning 2.
    expect(
      await contract.hasVoted(2n, voter.address),
    ).to.equal(false);

    // Väljaren röstar även i omröstning 2.
    await (
      await contract.connect(voter).vote(2n, 1n)
    ).wait();

    // Väljaren ska vara registrerad i båda omröstningarna.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(true);

    expect(
      await contract.hasVoted(2n, voter.address),
    ).to.equal(true);

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(2n, 1n)).to.equal(1n);
  });

  it("låter olika plånböcker rösta på samma alternativ", async function () {
    const { contract, voter, secondVoter } =
      await deployWithPolls();

    // Båda väljarna röstar Ja i samma omröstning.
    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    await (
      await contract.connect(secondVoter).vote(1n, 0n)
    ).wait();

    // Ja ska nu ha två röster.
    expect(await contract.getVoteCount(1n, 0n)).to.equal(2n);

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(true);

    expect(
      await contract.hasVoted(1n, secondVoter.address),
    ).to.equal(true);
  });

  it("låter väljaren göra ett nytt försök efter ett ogiltigt val", async function () {
    const { contract, voter } = await deployWithPolls();

    // Alternativ 2 finns inte.
    await expect(
      contract.connect(voter).vote(1n, 2n),
    ).to.be.revertedWith("Invalid option index");

    // Ett misslyckat försök får inte förbruka rösträtten.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    // Väljaren ska kunna rösta på ett giltigt alternativ.
    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
  });

  it("förhindrar dubbelröstning även efter ändrad rösträtt", async function () {
    const { contract, voter } = await deployWithPolls();

    // Väljaren röstar Ja.
    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    // Administratören återkallar rösträtten.
    await (
      await contract.setVoterEligibility(1n, voter.address, false)
    ).wait();

    // Administratören ger tillbaka rösträtten.
    await (
      await contract.setVoterEligibility(1n, voter.address, true)
    ).wait();

    // Den tidigare rösten ska fortfarande finnas.
    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Already voted");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
  });

});