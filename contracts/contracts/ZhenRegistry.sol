// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

/// @title ZhenRegistry
/// @notice Onchain "Zhen Verified" badges for TapeOut circuits, netlists and processors on X Layer.
/// A seller pays the fee and submits a verdict signed by the Zhen signer. The signature is bound to this
/// chain and contract (EIP-712 domain), to the seller (msg.sender), to a one-time nonce and to a deadline.
/// A badge records what Zhen found at `checkedAtBlock`; readers should compare that block with the chain
/// head and re-check stale badges. Danger verdicts are never badged.
contract ZhenRegistry is Ownable2Step, EIP712 {
    /// @dev Subject kinds, matching the Zhen API.
    uint8 public constant KIND_CIRCUIT = 1;
    uint8 public constant KIND_NETLIST = 2;
    uint8 public constant KIND_PROCESSOR = 3;

    /// @dev Verdict levels, matching the Zhen API. DANGER is never badged.
    uint8 public constant LEVEL_CLEAR = 0;
    uint8 public constant LEVEL_CAUTION = 1;
    uint8 public constant LEVEL_DANGER = 2;

    bytes32 public constant VERDICT_TYPEHASH = keccak256(
        "Verdict(bytes32 subject,uint8 kind,bytes32 verdictHash,uint8 level,uint64 checkedAtBlock,address seller,uint256 nonce,uint64 deadline)"
    );

    struct Verdict {
        bytes32 subject; // circuitSubject(processor, id), a netlistId, or bytes32(uint256(uint160(processor)))
        uint8 kind;
        bytes32 verdictHash; // keccak256 of the canonical verdict JSON returned by the Zhen API
        uint8 level;
        uint64 checkedAtBlock;
        address seller;
        uint256 nonce;
        uint64 deadline; // unix seconds
    }

    struct Badge {
        bytes32 verdictHash;
        address seller;
        uint64 checkedAtBlock;
        uint64 issuedAtBlock;
        uint8 kind;
        uint8 level;
        bool revoked;
    }

    address public signer;
    uint256 public fee;
    mapping(bytes32 subject => Badge) private _badges;
    mapping(address seller => mapping(uint256 nonce => bool)) public nonceUsed;

    event Attested(
        bytes32 indexed subject, address indexed seller, uint8 kind, uint8 level, bytes32 verdictHash, uint64 checkedAtBlock
    );
    event Revoked(bytes32 indexed subject, string reason);
    event SignerChanged(address indexed previous, address indexed next);
    event FeeChanged(uint256 previous, uint256 next);
    event Withdrawn(address indexed to, uint256 amount);

    error WrongFee(uint256 sent, uint256 required);
    error NotSeller();
    error Expired();
    error NonceUsed();
    error BadSignature();
    error DangerNotBadged();
    error UnknownKind();
    error ZeroAddress();
    error NothingToRevoke();
    error TransferFailed();
    error SubjectRevoked();
    error StaleVerdict();
    error FutureBlock();
    error RenounceDisabled();

    constructor(address initialOwner, address initialSigner, uint256 initialFee)
        Ownable(initialOwner)
        EIP712("ZhenRegistry", "1")
    {
        if (initialSigner == address(0)) revert ZeroAddress();
        signer = initialSigner;
        fee = initialFee;
        emit SignerChanged(address(0), initialSigner);
        emit FeeChanged(0, initialFee);
    }

    /// @notice Subject id for a taped circuit: keccak256(abi.encode(KIND_CIRCUIT, processor, id)).
    function circuitSubject(address processor, uint256 id) public pure returns (bytes32) {
        return keccak256(abi.encode(KIND_CIRCUIT, processor, id));
    }

    /// @notice EIP-712 digest the Zhen signer signs for `v`.
    function verdictDigest(Verdict calldata v) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    VERDICT_TYPEHASH, v.subject, v.kind, v.verdictHash, v.level, v.checkedAtBlock, v.seller, v.nonce, v.deadline
                )
            )
        );
    }

    /// @notice Record a badge for a Zhen-signed verdict. The caller must be the seller named in it.
    function attest(Verdict calldata v, bytes calldata signature) external payable {
        if (msg.value != fee) revert WrongFee(msg.value, fee);
        if (v.seller != msg.sender) revert NotSeller();
        if (block.timestamp > v.deadline) revert Expired();
        if (v.kind < KIND_CIRCUIT || v.kind > KIND_PROCESSOR) revert UnknownKind();
        if (v.level >= LEVEL_DANGER) revert DangerNotBadged();
        if (v.checkedAtBlock > block.number) revert FutureBlock();
        if (nonceUsed[msg.sender][v.nonce]) revert NonceUsed();
        if (ECDSA.recover(verdictDigest(v), signature) != signer) revert BadSignature();

        // A revoked badge stays revoked, and only a strictly newer check may replace a badge. A different
        // seller may replace it (circuits change hands); the Zhen API signs only for the current holder.
        Badge storage current = _badges[v.subject];
        if (current.seller != address(0)) {
            if (current.revoked) revert SubjectRevoked();
            if (v.checkedAtBlock <= current.checkedAtBlock) revert StaleVerdict();
        }

        nonceUsed[msg.sender][v.nonce] = true;
        _badges[v.subject] = Badge({
            verdictHash: v.verdictHash,
            seller: msg.sender,
            checkedAtBlock: v.checkedAtBlock,
            issuedAtBlock: uint64(block.number),
            kind: v.kind,
            level: v.level,
            revoked: false
        });
        emit Attested(v.subject, msg.sender, v.kind, v.level, v.verdictHash, v.checkedAtBlock);
    }

    /// @notice Latest badge for a subject (all zero when none).
    function badgeOf(bytes32 subject) external view returns (Badge memory) {
        return _badges[subject];
    }

    /// @notice True when the subject has an unrevoked badge.
    function isVerified(bytes32 subject) external view returns (bool) {
        Badge storage b = _badges[subject];
        return b.seller != address(0) && !b.revoked;
    }

    function revoke(bytes32 subject, string calldata reason) external onlyOwner {
        Badge storage b = _badges[subject];
        if (b.seller == address(0) || b.revoked) revert NothingToRevoke();
        b.revoked = true;
        emit Revoked(subject, reason);
    }

    /// @dev Disabled: without an owner, badges could never be revoked and fees would be locked.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    function setSigner(address next) external onlyOwner {
        if (next == address(0)) revert ZeroAddress();
        emit SignerChanged(signer, next);
        signer = next;
    }

    function setFee(uint256 next) external onlyOwner {
        emit FeeChanged(fee, next);
        fee = next;
    }

    function withdraw(address payable to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = address(this).balance;
        emit Withdrawn(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
