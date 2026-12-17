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

    // Sparar antalet röster per omröstning och svarsalternativ.
    mapping(uint256 => mapping(uint256 => uint256)) private voteCounts;

    // VC-10: Håller reda på vilka plånböcker som redan har röstat.
    // false = har inte röstat.
    // true = har röstat.
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    // Händelser som registreras på blockkedjan.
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
        require(msg.sender == admin, "Only admin");

        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        require(voter != address(0), "Invalid voter address");

        voterEligibility[pollId][voter] = allowed;

        emit VoterEligibilityUpdated(pollId, voter, allowed);
    }

    // Kontrollerar om en adress har rösträtt.
    function isVoterEligible(
        uint256 pollId,
        address voter
    ) external view returns (bool) {
        return voterEligibility[pollId][voter];
    }

    // Kontrollerar att omröstningen finns och är öppen.
    function requirePollOpen(uint256 pollId) public view {
        require(pollId > 0 && pollId < nextPollId, "Poll does not exist");

        Poll storage poll = polls[pollId];

        require(block.timestamp >= poll.startTime, "Poll has not started");

        require(block.timestamp < poll.endTime, "Poll has ended");
    }

    // Registrerar en röst på ett svarsalternativ.
    function vote(uint256 pollId, uint256 optionIndex) external {
        // Kontrollera att omröstningen finns och är öppen.
        requirePollOpen(pollId);

        // Kontrollera att plånboken har rösträtt.
        require(voterEligibility[pollId][msg.sender], "Voter not eligible");

        // VC-10: Kontrollera att plånboken inte redan har röstat.
        require(!hasVoted[pollId][msg.sender], "Already voted");

        // Kontrollera att det valda svarsalternativet finns.
        require(
            optionIndex < polls[pollId].options.length,
            "Invalid option index"
        );

        // VC-10: Markera plånboken som att den har röstat.
        // Detta förhindrar att den kan rösta igen.
        hasVoted[pollId][msg.sender] = true;

        // Öka röstantalet för det valda alternativet.
        voteCounts[pollId][optionIndex]++;

        // Registrera händelsen på blockkedjan.
        emit VoteCast(pollId, msg.sender, optionIndex);
    }

    // Läser antalet röster för ett svarsalternativ.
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
