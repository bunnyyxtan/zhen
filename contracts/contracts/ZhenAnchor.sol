// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title ZhenAnchor
/// @notice Public, append-only log of Merkle roots of the Zhen index. Each root fingerprints every verdict Zhen
/// published for the snapshot it was built from (see docs/anchoring.md for the leaf format). Anyone can recompute
/// a verdict's leaf, fold it with its Merkle proof and compare the result with `rootAt(snapshotBlock)`.
/// Only the `anchorer` may write; the owner can replace the anchorer. Nothing here can alter a past root.
contract ZhenAnchor is Ownable2Step {
    address public anchorer;
    /// @notice Highest snapshot block anchored so far (0 before the first anchor).
    uint64 public latestBlock;
    /// @notice Number of roots anchored.
    uint256 public anchorCount;

    /// @dev snapshot block => root. Write-once; zero means "not anchored".
    mapping(uint64 snapshotBlock => bytes32 root) private _roots;

    event Anchored(bytes32 indexed root, uint64 indexed snapshotBlock, address indexed by);
    event AnchorerChanged(address indexed previous, address indexed next);

    error NotAnchorer();
    error ZeroAddress();
    error ZeroRoot();
    error BadBlock();
    error RenounceDisabled();

    constructor(address initialOwner, address initialAnchorer) Ownable(initialOwner) {
        if (initialAnchorer == address(0)) revert ZeroAddress();
        anchorer = initialAnchorer;
        emit AnchorerChanged(address(0), initialAnchorer);
    }

    /// @notice Record `root`, the Merkle root of the index snapshot taken at X Layer block `snapshotBlock`.
    /// Snapshot blocks must strictly increase and cannot be in the future, so history cannot be rewritten.
    function anchor(bytes32 root, uint64 snapshotBlock) external {
        if (msg.sender != anchorer) revert NotAnchorer();
        if (root == bytes32(0)) revert ZeroRoot();
        if (snapshotBlock == 0 || snapshotBlock <= latestBlock || snapshotBlock > block.number) revert BadBlock();
        _roots[snapshotBlock] = root;
        latestBlock = snapshotBlock;
        unchecked {
            ++anchorCount;
        }
        emit Anchored(root, snapshotBlock, msg.sender);
    }

    /// @notice Root anchored for a snapshot block (zero when none).
    function rootAt(uint64 snapshotBlock) external view returns (bytes32) {
        return _roots[snapshotBlock];
    }

    /// @notice Latest anchored root (zero before the first anchor).
    function latestRoot() external view returns (bytes32) {
        return _roots[latestBlock];
    }

    function setAnchorer(address next) external onlyOwner {
        if (next == address(0)) revert ZeroAddress();
        emit AnchorerChanged(anchorer, next);
        anchorer = next;
    }

    /// @dev Disabled: without an owner the anchorer could never be replaced.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }
}
