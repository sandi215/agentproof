// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/AgentProofReceipts.sol";

/// @notice Deploy AgentProofReceipts.
/// @dev Usage:
///   Testnet (chain 1952, faucet 0.2 OKB/day):
///     forge script script/Deploy.s.sol --rpc-url https://testrpc.xlayer.tech \
///       --broadcast --private-key $DEPLOYER_PK
///   Mainnet (chain 196) — ONLY once mainnet OKB gas is sourced (see README risk #1):
///     forge script script/Deploy.s.sol --rpc-url https://rpc.xlayer.tech \
///       --broadcast --private-key $DEPLOYER_PK
///   Never commit a private key. DEPLOYER_PK comes from the environment only.
contract Deploy is Script {
    function run() external returns (AgentProofReceipts deployed) {
        vm.startBroadcast();
        deployed = new AgentProofReceipts();
        vm.stopBroadcast();
    }
}
