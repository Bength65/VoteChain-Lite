import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

async function deployWithPoll() {
  const [admin, voter, secondVoter, outsider] =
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

    await networkHelpers.time.increaseTo(startTime);

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);

    await expect(
      contract.connect(voter).vote(1n, 0n),
    )
      .to.emit(contract, "VoteCast")
      .withArgs(1n, voter.address, 0n);

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);

    await (
      await contract.connect(secondVoter).vote(1n, 1n)
    ).wait();

    expect(await contract.getVoteCount(1n, 0n)).to.equal(1n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(1n);
  });

  it("stoppar väljare som saknar rösträtt", async function () {
    const { contract, outsider, startTime } =
      await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime);

    await expect(
      contract.connect(outsider).vote(1n, 0n),
    ).to.be.revertedWith("Voter not eligible");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("avvisar ett ogiltigt svarsalternativ", async function () {
    const { contract, voter, startTime } =
      await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime);

    await expect(
      contract.connect(voter).vote(1n, 2n),
    ).to.be.revertedWith("Invalid option index");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
    expect(await contract.getVoteCount(1n, 1n)).to.equal(0n);
  });

  it("stoppar röster före starttiden", async function () {
    const { contract, voter } =
      await deployWithPoll();

    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Poll has not started");

    expect(await contract.getVoteCount(1n, 0n)).to.equal(0n);
  });

  it("stoppar röster efter sluttiden", async function () {
    const { contract, voter, endTime } =
      await deployWithPoll();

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