import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

// Skapa en ny kontraktsinstans inför varje test.
async function deployWithPolls() {
  const [admin, voter] = await ethers.getSigners();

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

  // Omröstningarna öppnar om en timme
  // och stänger en timme efter öppnandet.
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

  // Ge väljaren rösträtt endast i omröstning 1.
  await (
    await contract.setVoterEligibility(
      1n,
      voter.address,
      true,
    )
  ).wait();

  return {
    contract,
    admin,
    voter,
    startTime,
    endTime,
  };
}

describe("VoteChainLite - negativa fall och tidsgränser", function () {

  it("stoppar röster en sekund före start", async function () {
    const { contract, voter, startTime } =
      await deployWithPolls();

    // Nästa transaktionsblock får exakt den angivna tiden.
    await networkHelpers.time.setNextBlockTimestamp(
      startTime - 1,
    );

    await expect(
      contract.connect(voter).vote(1n, 0n, {
        gasLimit: 300000n,
      }),
    ).to.be.revertedWith("Poll has not started");

    // Kontrollera att försöket inte ändrade röststatusen.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(0n);
  });

  it("registrerar en röst exakt vid starttiden", async function () {
    const { contract, voter, startTime } =
      await deployWithPolls();

    await networkHelpers.time.setNextBlockTimestamp(
      startTime,
    );

    const transaction = await contract.connect(voter).vote(
      1n,
      0n,
      { gasLimit: 300000n },
    );

    const receipt = await transaction.wait();

    if (!receipt) {
      throw new Error("Transaktionskvitto saknas");
    }

    // Kontrollera att rösten verkligen registrerades
    // i ett block med den exakta starttiden.
    const voteBlock = await ethers.provider.getBlock(
      receipt.blockNumber,
    );

    expect(voteBlock?.timestamp).to.equal(startTime);
    expect(receipt.status).to.equal(1);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(1n);

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(true);
  });

  it("registrerar en röst en sekund före sluttiden", async function () {
    const { contract, voter, endTime } =
      await deployWithPolls();

    await networkHelpers.time.setNextBlockTimestamp(
      endTime - 1,
    );

    const transaction = await contract.connect(voter).vote(
      1n,
      1n,
      { gasLimit: 300000n },
    );

    const receipt = await transaction.wait();

    if (!receipt) {
      throw new Error("Transaktionskvitto saknas");
    }

    // Verifiera tidsstämpeln i blocket där rösten sparades.
    const voteBlock = await ethers.provider.getBlock(
      receipt.blockNumber,
    );

    expect(voteBlock?.timestamp).to.equal(endTime - 1);
    expect(receipt.status).to.equal(1);

    expect(
      await contract.getVoteCount(1n, 1n),
    ).to.equal(1n);
  });

  it("stoppar röster exakt vid sluttiden", async function () {
    const { contract, voter, endTime } =
      await deployWithPolls();

    await networkHelpers.time.setNextBlockTimestamp(
      endTime,
    );

    await expect(
      contract.connect(voter).vote(1n, 0n, {
        gasLimit: 300000n,
      }),
    ).to.be.revertedWith("Poll has ended");

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(0n);
  });

  it("stoppar röster efter sluttiden", async function () {
    const { contract, voter, endTime } =
      await deployWithPolls();

    await networkHelpers.time.setNextBlockTimestamp(
      endTime + 1,
    );

    await expect(
      contract.connect(voter).vote(1n, 0n, {
        gasLimit: 300000n,
      }),
    ).to.be.revertedWith("Poll has ended");

    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(0n);
  });

  it("stoppar en väljare som bara har rösträtt i en annan omröstning", async function () {
    const { contract, voter, startTime } =
      await deployWithPolls();

    await networkHelpers.time.increaseTo(startTime);

    // Väljaren har rösträtt i omröstning 1.
    expect(
      await contract.isVoterEligible(1n, voter.address),
    ).to.equal(true);

    // Försöket att rösta i omröstning 2 ska stoppas.
    await expect(
      contract.connect(voter).vote(2n, 0n),
    ).to.be.revertedWith("Voter not eligible");

    expect(
      await contract.getVoteCount(2n, 0n),
    ).to.equal(0n);

    expect(
      await contract.hasVoted(2n, voter.address),
    ).to.equal(false);
  });

  it("stoppar administratören om den saknar rösträtt", async function () {
    const { contract, admin, startTime } =
      await deployWithPolls();

    await networkHelpers.time.increaseTo(startTime);

    // Administratörsrollen ger ingen automatisk rösträtt.
    await expect(
      contract.connect(admin).vote(1n, 0n),
    ).to.be.revertedWith("Voter not eligible");

    expect(
      await contract.hasVoted(1n, admin.address),
    ).to.equal(false);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(0n);
  });

  it("stoppar en väljare vars rösträtt har återkallats", async function () {
    const { contract, voter, startTime } =
      await deployWithPolls();

    // Administratören återkallar väljarens rösträtt.
    await (
      await contract.setVoterEligibility(
        1n,
        voter.address,
        false,
      )
    ).wait();

    await networkHelpers.time.increaseTo(startTime);

    await expect(
      contract.connect(voter).vote(1n, 0n),
    ).to.be.revertedWith("Voter not eligible");

    // Inga röster eller röstmarkeringar ska ha sparats.
    expect(
      await contract.hasVoted(1n, voter.address),
    ).to.equal(false);

    expect(
      await contract.getVoteCount(1n, 0n),
    ).to.equal(0n);
  });

});