// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title TapTrustRegistry
 * @notice Minimal on-chain registry for trusted issuer keys, revocation Merkle roots,
 *         and tamper-evident device access-log Merkle roots.
 *         Never stores personal data on-chain.
 */
contract TapTrustRegistry is AccessControl {
    bytes32 public constant ANCHORER_ROLE = keccak256("ANCHORER_ROLE");

    struct Issuer {
        bytes32 kid;
        bytes32 pubKey;
        string name;
        uint8 role; // 1 = identity, 2 = grant
        bool active;
        uint64 since;
    }

    struct RevocationRecord {
        uint64 version;
        bytes32 root;
        uint64 ts;
    }

    struct LogAnchor {
        bytes32 root;
        uint32 count;
        uint64 fromTs;
        uint64 toTs;
        uint64 ts;
    }

    mapping(bytes32 => Issuer) private _issuers;
    bytes32[] private _issuerKids;

    mapping(bytes32 => RevocationRecord) private _revocations;
    mapping(bytes32 => LogAnchor[]) private _anchors;

    event IssuerRegistered(bytes32 indexed kid, bytes32 pubKey, string name, uint8 role);
    event IssuerDeactivated(bytes32 indexed kid);
    event RevocationRootPublished(bytes32 indexed scope, uint64 version, bytes32 root);
    event LogRootAnchored(
        bytes32 indexed deviceId,
        bytes32 root,
        uint32 count,
        uint64 fromTs,
        uint64 toTs
    );

    error DuplicateIssuer(bytes32 kid);
    error IssuerNotFound(bytes32 kid);
    error IssuerAlreadyInactive(bytes32 kid);
    error InvalidRole(uint8 role);
    error InvalidPublicKey();
    error InvalidVersion(uint64 current, uint64 provided);
    error EmptyBatch();
    error InvalidTimeRange(uint64 fromTs, uint64 toTs);

    constructor(address admin, address anchorer) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHORER_ROLE, anchorer);
    }

    function registerIssuer(
        bytes32 pubKey,
        string calldata name,
        uint8 role
    ) external onlyRole(DEFAULT_ADMIN_ROLE) returns (bytes32 kid) {
        if (pubKey == bytes32(0)) revert InvalidPublicKey();
        if (role != 1 && role != 2) revert InvalidRole(role);

        kid = sha256(abi.encodePacked(pubKey));
        if (_issuers[kid].since != 0) revert DuplicateIssuer(kid);

        _issuers[kid] = Issuer({
            kid: kid,
            pubKey: pubKey,
            name: name,
            role: role,
            active: true,
            since: uint64(block.timestamp)
        });
        _issuerKids.push(kid);

        emit IssuerRegistered(kid, pubKey, name, role);
    }

    function deactivateIssuer(bytes32 kid) external onlyRole(DEFAULT_ADMIN_ROLE) {
        Issuer storage issuer = _issuers[kid];
        if (issuer.since == 0) revert IssuerNotFound(kid);
        if (!issuer.active) revert IssuerAlreadyInactive(kid);

        issuer.active = false;
        emit IssuerDeactivated(kid);
    }

    function publishRevocationRoot(
        bytes32 scope,
        uint64 version,
        bytes32 root
    ) external onlyRole(ANCHORER_ROLE) {
        RevocationRecord storage current = _revocations[scope];
        if (version <= current.version) revert InvalidVersion(current.version, version);

        _revocations[scope] = RevocationRecord({
            version: version,
            root: root,
            ts: uint64(block.timestamp)
        });

        emit RevocationRootPublished(scope, version, root);
    }

    function anchorLogRoot(
        bytes32 deviceId,
        bytes32 root,
        uint32 count,
        uint64 fromTs,
        uint64 toTs
    ) external onlyRole(ANCHORER_ROLE) {
        if (count == 0) revert EmptyBatch();
        if (fromTs > toTs) revert InvalidTimeRange(fromTs, toTs);

        _anchors[deviceId].push(
            LogAnchor({
                root: root,
                count: count,
                fromTs: fromTs,
                toTs: toTs,
                ts: uint64(block.timestamp)
            })
        );

        emit LogRootAnchored(deviceId, root, count, fromTs, toTs);
    }

    function getIssuer(bytes32 kid) external view returns (Issuer memory) {
        return _issuers[kid];
    }

    function issuerCount() external view returns (uint256) {
        return _issuerKids.length;
    }

    function latestRevocation(
        bytes32 scope
    ) external view returns (uint64 version, bytes32 root, uint64 ts) {
        RevocationRecord storage rec = _revocations[scope];
        return (rec.version, rec.root, rec.ts);
    }

    function anchorCount(bytes32 deviceId) external view returns (uint256) {
        return _anchors[deviceId].length;
    }

    function getAnchor(
        bytes32 deviceId,
        uint256 index
    )
        external
        view
        returns (bytes32 root, uint32 count, uint64 fromTs, uint64 toTs, uint64 ts)
    {
        LogAnchor storage a = _anchors[deviceId][index];
        return (a.root, a.count, a.fromTs, a.toTs, a.ts);
    }
}
