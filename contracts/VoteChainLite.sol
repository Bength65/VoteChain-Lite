// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.39;

contract VoteChainLite {
    struct Poll {
        string title;
        string[] options;
        uint256 startTime;
        uint256 endTime;
    }

    mapping(uint256 => Poll) private polls;
    uint256 private nextPollId = 1;

    address private immutable admin;
    mapping(address => bool) private pollCreators;

    mapping(uint256 => mapping(address => bool)) private voterEligibility;

    mapping(uint256 => mapping(uint256 => uint256)) private voteCounts;

    mapping(uint256 => mapping(address => bool)) public hasVoted;

    event PollCreated(
        uint256 indexed pollId,
        uint256 startTime,
        uint256 endTime
    );

    event PollCreatorUpdated(address indexed account, bool allowed);

    event VoterEligibilityUpdated(
        uint256 indexed pollId,
        address indexed voter,
        bool allowed
    );

    event VoteCast(
        uint256 indexed pollId,
        address indexed voter,
        uint256 optionIndex
    );

    constructor() {
        admin = msg.sender;
    }

    modifier onlyPollCreator() {
        require(
            msg.sender == admin || pollCreators[msg.sender],
            "Not authorized"
        );
        _;
    }

    function setPollCreator(address account, bool allowed) external {
        require(msg.sender == admin, "Only admin");

        pollCreators[account] = allowed;

        emit PollCreatorUpdated(account, allowed);
    }

    function createPoll(
        string calldata title,
        string[] calldata options,
        uint256 startTime,
        uint256 endTime
    ) external onlyPollCreator returns (uint256) {
        require(bytes(title).length > 0, "Empty title");
        require(options.length >= 2, "At least two options");

        require(
            startTime > block.timestamp,
            "Start time must be in the future"
        );

        require(endTime > startTime, "End time must be after start time");

        for (uint256 i = 0; i < options.length; i++) {
            require(bytes(options[i]).length > 0, "Empty option");
        }

        uint256 pollId = nextPollId;
        nextPollId++;

        Poll storage poll = polls[pollId];

        poll.title = title;
        poll.startTime = startTime;
        poll.endTime = endTime;

        for (uint256 i = 0; i < options.length; i++) {
            poll.options.push(options[i]);
        }

        emit PollCreated(pollId, startTime, endTime);

        return pollId;
    }

    function getPoll(uint256 pollId) external view returns (Poll memory) {
        return polls[pollId];
    }

    function setVoterEligibility(
        uint256 pollId,
        address voter,
        bool allowed
    ) external {
        require(msg.sender == admin, "Only admin");

        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        require(voter != address(0), "Invalid voter address");

        voterEligibility[pollId][voter] = allowed;

        emit VoterEligibilityUpdated(pollId, voter, allowed);
    }

    function isVoterEligible(
        uint256 pollId,
        address voter
    ) external view returns (bool) {
        return voterEligibility[pollId][voter];
    }

    function requirePollOpen(uint256 pollId) public view {
        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        Poll storage poll = polls[pollId];

        require(block.timestamp >= poll.startTime, "Poll has not started");

        require(block.timestamp < poll.endTime, "Poll has ended");
    }

    function vote(uint256 pollId, uint256 optionIndex) external {
        requirePollOpen(pollId);

        require(voterEligibility[pollId][msg.sender], "Voter not eligible");

        require(!hasVoted[pollId][msg.sender], "Already voted");

        require(
            optionIndex < polls[pollId].options.length,
            "Invalid option index"
        );

        hasVoted[pollId][msg.sender] = true;

        voteCounts[pollId][optionIndex]++;

        emit VoteCast(pollId, msg.sender, optionIndex);
    }

    function getVoteCount(
        uint256 pollId,
        uint256 optionIndex
    ) external view returns (uint256) {
        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        require(
            optionIndex < polls[pollId].options.length,
            "Invalid option index"
        );

        return voteCounts[pollId][optionIndex];
    }
}
