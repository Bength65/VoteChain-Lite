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

    event PollCreated(
        uint256 indexed pollId,
        uint256 startTime,
        uint256 endTime
    );
    event PollCreatorUpdated(address indexed account, bool allowed);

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
        // Avvisa en tom fråga innan vi delar ut ett ID eller sparar något.
        require(bytes(title).length > 0, "Empty title");
        // Kräv minst två svarsalternativ.
        require(options.length >= 2, "At least two options");
        // Kontrollera att start- och sluttid är giltiga.
        require(
            startTime > block.timestamp,
            "Start time must be in the future"
        );
        require(endTime > startTime, "End time must be after start time");

        // Kontrollera att varje svarsalternativ innehåller text.
        for (uint256 i = 0; i < options.length; i++) {
            require(bytes(options[i]).length > 0, "Empty option");
        }

        // Alla kontroller har passerat. Ge omröstningen ett ID och spara den.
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
}
