// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev Test stand-in for a TapeOut processor: only the ownerOf view ZhenRegistry reads, plus a setter.
contract MockProcessor {
    mapping(uint256 id => address) private _owners;

    function setOwner(uint256 id, address owner) external {
        _owners[id] = owner;
    }

    function ownerOf(uint256 id) external view returns (address) {
        address o = _owners[id];
        require(o != address(0), "no such circuit");
        return o;
    }
}
