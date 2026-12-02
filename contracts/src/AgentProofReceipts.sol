// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgentProofReceipts — verifiable work receipts for AI agents (X Layer)
/// @notice An agent uploads its deliverable to TapeRelay (1 MiB SHA-256 chunks,
///         client-verified) and records the file's root hash on-chain together
///         with its TapeOut circuit identity. Anyone can verify a receipt by
///         re-fetching the file from TapeRelay, re-hashing the chunks, and
///         comparing against the stored rootHash. One altered byte -> mismatch.
/// @dev v1: no payments, no access control beyond msg.sender == agent.
///      A per-receipt fee can be added later as a payable issueReceipt.
contract AgentProofReceipts {
    struct Receipt {
        uint256 id;
        bytes32 rootHash;      // SHA-256 root hash of the deliverable (TapeRelay)
        address agent;         // wallet that issued the receipt
        string agentCircuitId; // TapeOut circuit identity, e.g. "1.2.0"
        address client;        // who the work was done for (may be address(0))
        string jobId;          // free-form job reference chosen by the agent
        string metadataURI;    // TapeRelay share link / manifest URI
        uint256 timestamp;     // block.timestamp at issuance
    }

    uint256 public nextReceiptId;
    mapping(uint256 => Receipt) private _receipts;
    mapping(address => uint256[]) private _byAgent;
    mapping(address => uint256[]) private _byClient;

    event ReceiptIssued(
        uint256 indexed id,
        bytes32 indexed rootHash,
        address indexed agent,
        address client,
        string agentCircuitId,
        string jobId,
        uint256 timestamp
    );

    /// @notice Issue a receipt for a delivered file.
    /// @param rootHash SHA-256 root hash of the deliverable as stored on TapeRelay.
    /// @param agentCircuitId The issuing agent's TapeOut circuit id, e.g. "1.2.0".
    /// @param client The client the work was done for (address(0) allowed).
    /// @param jobId Free-form job reference (e.g. "audit-2026-11-30").
    /// @param metadataURI TapeRelay share link / manifest URI for the file.
    /// @return id The new receipt id.
    function issueReceipt(
        bytes32 rootHash,
        string calldata agentCircuitId,
        address client,
        string calldata jobId,
        string calldata metadataURI
    ) external returns (uint256 id) {
        require(rootHash != bytes32(0), "AgentProof: empty root hash");
        require(bytes(agentCircuitId).length > 0, "AgentProof: empty circuit id");

        id = nextReceiptId;
        _receipts[id] = Receipt({
            id: id,
            rootHash: rootHash,
            agent: msg.sender,
            agentCircuitId: agentCircuitId,
            client: client,
            jobId: jobId,
            metadataURI: metadataURI,
            timestamp: block.timestamp
        });
        _byAgent[msg.sender].push(id);
        if (client != address(0)) {
            _byClient[client].push(id);
        }
        unchecked {
            ++nextReceiptId;
        }

        emit ReceiptIssued(
            id,
            rootHash,
            msg.sender,
            client,
            agentCircuitId,
            jobId,
            block.timestamp
        );
    }

    /// @notice Read a receipt by id. Off-chain verifiers compare
    ///         `rootHash` against a locally re-computed hash of the file
    ///         fetched from TapeRelay.
    function getReceipt(uint256 id) external view returns (Receipt memory) {
        require(id < nextReceiptId, "AgentProof: receipt does not exist");
        return _receipts[id];
    }

    /// @notice Check a candidate hash against a stored receipt.
    /// @return matches True iff `candidateHash` equals the stored rootHash.
    function verifyReceipt(uint256 id, bytes32 candidateHash) external view returns (bool matches) {
        require(id < nextReceiptId, "AgentProof: receipt does not exist");
        return _receipts[id].rootHash == candidateHash;
    }

    function receiptIdsByAgent(address agent) external view returns (uint256[] memory) {
        return _byAgent[agent];
    }

    function receiptIdsByClient(address client) external view returns (uint256[] memory) {
        return _byClient[client];
    }
}
