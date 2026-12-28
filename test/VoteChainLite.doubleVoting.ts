import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

async function deployWithPolls() {
  const [admin, voter, secondVoter] =
    await ethers.getSigners();

  const contract = await ethers.deployContract(
    "VoteChainLite",
    [],
    admin,
  );

  await contract.waitForDeployment();

  const block = await ethers.provider.getBlock("latest");

  if (!block) {
    throw new Error("Kunde inte läsa senaste blocket");
  }

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;

  await (
    await contract.createPoll(
      "Ska vi ordna en vårträff?",
      ["Ja", "Nej"],
      startTime,
      endTime,
    )
  ).wait();

  await (
    await contract.createPoll(
      "Ska vi ordna en höstträff?",
      ["Ja", "Nej"],
      startTime,
      endTime,
    )
  ).wait();

  await (
    await contract.setVoterEligibility(1n, voter.address, true)
  ).wait();

  await (
    await contract.setVoterEligibility(2n, voter.address, true)
  ).wait();

  await (
    await contract.setVoterEligibility(1n, secondVoter.address, true)
  ).wait();

  await networkHelpers.time.increaseTo(startTime);

  return { contract, voter, secondVoter };
}

describe("VoteChainLite - dubbelröstning", function () {

  it("stoppar en väljare från att rösta två gånger", async function () {
    const { contract, voter } = await deployWithPolls();

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(true);

    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Already voted");

    await expect(
      contract.connect(voter).vote(1n, 1n),
    ).to.be.revertedWith("Already voted");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("låter samma plånbok rösta i olika omröstningar", async function () {
    const { contract, voter } = await deployWithPolls();

    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    expect(
      await contract.hasVoted(2n, voter.address),
    ).to.equal(false);

    await (
      await contract.connect(voter).vote(2n, 1n)
    ).wait();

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

    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    await (
      await contract.connect(secondVoter).vote(1n, 0n)
    ).wait();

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

    await expect(
      contract.connect(voter).vote(1n, 2n),
    ).to.be.revertedWith("Invalid option index");

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
  });

  it("förhindrar dubbelröstning även efter ändrad rösträtt", async function () {
    const { contract, voter } = await deployWithPolls();

    await (
      await contract.connect(voter).vote(1n, 0n)
    ).wait();

    await (
      await contract.setVoterEligibility(1n, voter.address, false)
    ).wait();

    await (
      await contract.setVoterEligibility(1n, voter.address, true)
    ).wait();

    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Already voted");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
  });

});