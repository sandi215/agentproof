// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/AgentProofReceipts.sol";

contract AgentProofReceiptsTest is Test {
    AgentProofReceipts receipts;

    bytes32 constant ROOT = keccak256("deliverable");
    string constant CIRCUIT = "1.2.0";
    address constant CLIENT = address(0x1234);

    function setUp() public {
        receipts = new AgentProofReceipts();
    }

    function testIssueAndRead() public {
        uint256 id = receipts.issueReceipt(ROOT, CIRCUIT, CLIENT, "job-1", "tape://relay/abc");
        assertEq(id, 0);
        assertEq(receipts.nextReceiptId(), 1);

        AgentProofReceipts.Receipt memory r = receipts.getReceipt(0);
        assertEq(r.rootHash, ROOT);
        assertEq(r.agent, address(this));
        assertEq(r.agentCircuitId, CIRCUIT);
        assertEq(r.client, CLIENT);
        assertEq(r.jobId, "job-1");
        assertEq(r.metadataURI, "tape://relay/abc");
        assertEq(r.timestamp, block.timestamp);
    }

    function testVerifyReceipt() public {
        uint256 id = receipts.issueReceipt(ROOT, CIRCUIT, CLIENT, "job-1", "tape://relay/abc");
        assertTrue(receipts.verifyReceipt(id, ROOT));
        assertFalse(receipts.verifyReceipt(id, keccak256("tampered")));
    }

    function testRevertsOnEmptyRootHash() public {
        vm.expectRevert("AgentProof: empty root hash");
        receipts.issueReceipt(bytes32(0), CIRCUIT, CLIENT, "job-1", "tape://relay/abc");
    }

    function testRevertsOnEmptyCircuitId() public {
        vm.expectRevert("AgentProof: empty circuit id");
        receipts.issueReceipt(ROOT, "", CLIENT, "job-1", "tape://relay/abc");
    }

    function testListsByAgentAndClient() public {
        receipts.issueReceipt(ROOT, CIRCUIT, CLIENT, "job-1", "tape://relay/abc");
        receipts.issueReceipt(keccak256("other"), CIRCUIT, CLIENT, "job-2", "tape://relay/def");

        uint256[] memory byAgent = receipts.receiptIdsByAgent(address(this));
        assertEq(byAgent.length, 2);
        assertEq(byAgent[0], 0);
        assertEq(byAgent[1], 1);

        uint256[] memory byClient = receipts.receiptIdsByClient(CLIENT);
        assertEq(byClient.length, 2);
    }

    function testZeroClientNotListed() public {
        receipts.issueReceipt(ROOT, CIRCUIT, address(0), "job-1", "tape://relay/abc");
        assertEq(receipts.receiptIdsByClient(address(0)).length, 0);
    }
}
