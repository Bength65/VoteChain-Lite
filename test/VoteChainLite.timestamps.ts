import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

async function deployWithPoll() {
  const [admin] = await ethers.getSigners();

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

  const transaction = await contract.createPoll(
    "Ska vi ordna en vårträff?",
    ["Ja", "Nej"],
    startTime,
    endTime,
  );

  await transaction.wait();

  return { contract, startTime, endTime };
}

describe("VoteChainLite - tidskontroll", function () {

  it("stoppar anrop före starttiden", async function () {
    const { contract, startTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime - 1);

    await expect(
      contract.requirePollOpen(1n),
    ).to.be.revertedWith("Poll has not started");
  });

  it("tillåter anrop exakt vid starttiden", async function () {
    const { contract, startTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime);

    await contract.requirePollOpen(1n);
  });

  it("tillåter anrop under omröstningen", async function () {
    const { contract, startTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(startTime + 1800);

    await contract.requirePollOpen(1n);
  });

  it("tillåter anrop en sekund före sluttiden", async function () {
    const { contract, endTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(endTime - 1);

    await contract.requirePollOpen(1n);
  });

  it("stoppar anrop exakt vid sluttiden", async function () {
    const { contract, endTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(endTime);

    await expect(
      contract.requirePollOpen(1n),
    ).to.be.revertedWith("Poll has ended");
  });

  it("stoppar anrop efter sluttiden", async function () {
    const { contract, endTime } = await deployWithPoll();

    await networkHelpers.time.increaseTo(endTime + 1);

    await expect(
      contract.requirePollOpen(1n),
    ).to.be.revertedWith("Poll has ended");
  });

  it("avvisar omröstningar som inte finns", async function () {
    const { contract } = await deployWithPoll();

    await expect(
      contract.requirePollOpen(0n),
    ).to.be.revertedWith("Poll does not exist");

    await expect(
      contract.requirePollOpen(2n),
    ).to.be.revertedWith("Poll does not exist");
  });

});