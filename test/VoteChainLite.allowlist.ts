import { expect } from "chai";
import { describe, it } from "mocha";
import { network } from "hardhat";

const { ethers } = await network.create();

// Varje test får en egen kontraktsinstans med en eller flera omröstningar.
// Det första testkontot blir admin eftersom det driftsätter kontraktet.
async function deployWithPolls(titles: string[]) {
  const [admin, chair, voter] = await ethers.getSigners();
  const contract = await ethers.deployContract("VoteChainLite", [], admin);
  await contract.waitForDeployment();

  const block = await ethers.provider.getBlock("latest");
  if (!block) throw new Error("Kunde inte läsa senaste blocket");

  const startTime = block.timestamp + 3600;
  const endTime = startTime + 3600;

  for (const title of titles) {
    const transaction = await contract.createPoll(
      title,
      ["Ja", "Nej"],
      startTime,
      endTime,
    );
    await transaction.wait();
  }

  return { contract, chair, voter };
}

describe("VoteChainLite - röstberättigade per omröstning", function () {
  it("håller isär listorna och låter admin återkalla behörighet", async function () {
    const { contract, voter } = await deployWithPolls(["Vårträff", "Höstträff"]);

    // Väljaren behöver läggas till uttryckligen.
    expect(await contract.isVoterEligible(1n, voter.address)).to.equal(false);

    await expect(contract.setVoterEligibility(1n, voter.address, true))
      .to.emit(contract, "VoterEligibilityUpdated")
      .withArgs(1n, voter.address, true);

    // Samma adress har olika behörighet i de två omröstningarna.
    expect(await contract.isVoterEligible(1n, voter.address)).to.equal(true);
    expect(await contract.isVoterEligible(2n, voter.address)).to.equal(false);

    await (await contract.setVoterEligibility(2n, voter.address, true)).wait();

    await expect(contract.setVoterEligibility(1n, voter.address, false))
      .to.emit(contract, "VoterEligibilityUpdated")
      .withArgs(1n, voter.address, false);

    // Återkallelsen gäller bara omröstning 1.
    expect(await contract.isVoterEligible(1n, voter.address)).to.equal(false);
    expect(await contract.isVoterEligible(2n, voter.address)).to.equal(true);
  });

  it("hindrar både väljare och omröstningsskapare från att ändra listan", async function () {
    const { contract, chair, voter } = await deployWithPolls(["Vårträff"]);

    await (await contract.setPollCreator(chair.address, true)).wait();

    await expect(
      contract.connect(chair).setVoterEligibility(1n, voter.address, true),
    ).to.be.revertedWith("Only admin");

    await expect(
      contract.connect(voter).setVoterEligibility(1n, voter.address, true),
    ).to.be.revertedWith("Only admin");

    expect(await contract.isVoterEligible(1n, voter.address)).to.equal(false);
  });

  it("avvisar ogiltiga omröstnings-ID:n och nolladressen", async function () {
    const { contract, voter } = await deployWithPolls(["Vårträff"]);

    // Bara ID 1 finns. ID 0 används aldrig och ID 2 är ännu ledigt.
    await expect(
      contract.setVoterEligibility(0n, voter.address, true),
    ).to.be.revertedWith("Poll does not exist");

    await expect(
      contract.setVoterEligibility(2n, voter.address, true),
    ).to.be.revertedWith("Poll does not exist");

    await expect(
      contract.setVoterEligibility(1n, ethers.ZeroAddress, true),
    ).to.be.revertedWith("Invalid voter address");
  });
});