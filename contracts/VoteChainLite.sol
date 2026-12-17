// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.39;

contract VoteChainLite {
    // Informationen som sparas för varje omröstning.
    struct Poll {
        string title;
        string[] options;
        uint256 startTime;
        uint256 endTime;
    }

    // Varje omröstning har ett unikt ID.
    mapping(uint256 => Poll) private polls;
    uint256 private nextPollId = 1;

    // Administratör och behöriga omröstningsskapare.
    address private immutable admin;
    mapping(address => bool) private pollCreators;

    // Separat lista över röstberättigade för varje omröstning.
    mapping(uint256 => mapping(address => bool)) private voterEligibility;

    // Händelser som registreras på blockkedjan.
    event PollCreated(
        uint256 indexed pollId,
        uint256 startTime,
        uint256 endTime
    );
    // Händelser för att logga ändringar i behörigheter.
    event PollCreatorUpdated(address indexed account, bool allowed);
    // Händelser för att logga ändringar i röstberättigande.
    event VoterEligibilityUpdated(
        uint256 indexed pollId,
        address indexed voter,
        bool allowed
    );

    // Kontot som driftsätter kontraktet blir administratör.
    constructor() {
        admin = msg.sender;
    }

    // Kontrollerar vem som får skapa omröstningar.
    modifier onlyPollCreator() {
        require(
            msg.sender == admin || pollCreators[msg.sender],
            "Not authorized"
        );
        _;
    }

    // Administratören kan ge eller återkalla skaparbehörighet.
    function setPollCreator(address account, bool allowed) external {
        require(msg.sender == admin, "Only admin");

        pollCreators[account] = allowed;
        // Logga ändringen på blockkedjan.
        emit PollCreatorUpdated(account, allowed);
    }

    // Skapar en ny omröstning.
    function createPoll(
        string calldata title,
        string[] calldata options,
        uint256 startTime,
        uint256 endTime
    ) external onlyPollCreator returns (uint256) {
        // Validera frågan, alternativen och tiderna.
        require(bytes(title).length > 0, "Empty title");
        require(options.length >= 2, "At least two options");

        require(
            startTime > block.timestamp,
            "Start time must be in the future"
        );

        require(endTime > startTime, "End time must be after start time");

        // Kontrollera att inget svarsalternativ är tomt.
        for (uint256 i = 0; i < options.length; i++) {
            require(bytes(options[i]).length > 0, "Empty option");
        }

        // Tilldela ett unikt ID.
        uint256 pollId = nextPollId;
        nextPollId++;

        // Spara omröstningen permanent i kontraktets storage.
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

    // Läser en omröstning från kontraktet.
    function getPoll(uint256 pollId) external view returns (Poll memory) {
        return polls[pollId];
    }

    // Administratören hanterar vem som får rösta.
    function setVoterEligibility(
        uint256 pollId,
        address voter,
        bool allowed
    ) external {
        // Endast administratören kan ändra röstberättigande.
        require(msg.sender == admin, "Only admin");

        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");
        // Kontrollera att adressen inte är noll.
        require(voter != address(0), "Invalid voter address");

        voterEligibility[pollId][voter] = allowed;
        // Logga ändringen på blockkedjan.
        emit VoterEligibilityUpdated(pollId, voter, allowed);
    }

    // Kontrollerar om en adress har rösträtt.
    function isVoterEligible(
        uint256 pollId,
        address voter
    ) external view returns (bool) {
        return voterEligibility[pollId][voter];
    }

    // VC-08: Kontrollerar att omröstningen är öppen.
    function requirePollOpen(uint256 pollId) public view {
        // Kontrollera först att omröstningen finns.
        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        // Läs omröstningens sparade start- och sluttid.
        Poll storage poll = polls[pollId];

        // Tillåt från och med den exakta starttiden.
        require(block.timestamp >= poll.startTime, "Poll has not started");

        // Stoppa röster från och med den exakta sluttiden.
        require(block.timestamp < poll.endTime, "Poll has ended");
    }
}
