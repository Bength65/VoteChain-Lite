import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers } = await network.create();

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

    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    const asChair = voteChain.connect(chair);
    const asVoter = voteChain.connect(voter);
    const { startTime, endTime } = await getPollTimes();
    const options = ["Ja", "Nej"];

    await (
      await voteChain.createPoll("Administratörens fråga", options, startTime, endTime)
    ).wait();

    await expect(
      asChair.createPoll("Ordförandens fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");

    await expect(
      asChair.setPollCreator(chair.address, true),
    ).to.be.revertedWith("Only admin");

    await (await voteChain.setPollCreator(chair.address, true)).wait();

    await (
      await asChair.createPoll("Ordförandens fråga", options, startTime, endTime)
    ).wait();

    expect((await voteChain.getPoll(1)).title).to.equal("Administratörens fråga");
    expect((await voteChain.getPoll(2)).title).to.equal("Ordförandens fråga");

    await expect(
      asVoter.createPoll("Väljarens fråga", options, startTime, endTime),
    ).to.be.revertedWith("Not authorized");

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

    await expect(
      voteChain.createPoll(title, [], startTime, endTime),
    ).to.be.revertedWith("At least two options");

    await expect(
      voteChain.createPoll(title, ["Ja"], startTime, endTime),
    ).to.be.revertedWith("At least two options");

    const transaction = await voteChain.createPoll(
      title, ["Ja", "Nej"], startTime, endTime,
    );
    await transaction.wait();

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

    const pastStartTime = startTime - 7200;
    await expect(
      voteChain.createPoll(title, options, pastStartTime, endTime),
    ).to.be.revertedWith("Start time must be in the future");

    await expect(
      voteChain.createPoll(title, options, startTime, startTime - 1),
    ).to.be.revertedWith("End time must be after start time");

    await expect(
      voteChain.createPoll(title, options, startTime, startTime),
    ).to.be.revertedWith("End time must be after start time");

    const transaction = await voteChain.createPoll(
      title, options, startTime, endTime,
    );
    await transaction.wait();

    const poll = await voteChain.getPoll(1);
    expect(poll.startTime).to.equal(BigInt(startTime));
    expect(poll.endTime).to.equal(BigInt(endTime));
  });
    it("avvisar ett tomt svarsalternativ", async function () {
    const [admin] = await ethers.getSigners();
    const voteChain = await ethers.deployContract("VoteChainLite", [], admin);
    await voteChain.waitForDeployment();

    const { startTime, endTime } = await getPollTimes();

    await expect(
      voteChain.createPoll("Ska vi ordna en vårträff?", ["Ja", ""], startTime, endTime),
    ).to.be.revertedWith("Empty option");
  });
});