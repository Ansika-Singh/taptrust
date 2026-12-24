#pragma once

#include <stdint.h>
#include <string>
#include <vector>

namespace taptrust {

// Identical reason codes to packages/core/src/types.ts (PART D7)
enum class VerifyReason {
  OK,
  ERR_SIG_PASS,
  ERR_AUD,
  ERR_NONCE,
  ERR_REPLAY,
  ERR_EXPIRED,
  ERR_STALE_POLICY,
  ERR_ISSUER_UNTRUSTED,
  ERR_CRED_SIG,
  ERR_HOLDER_MISMATCH,
  ERR_CRED_EXPIRED,
  ERR_REVOKED,
  ERR_CLAIM_INVALID,
  ERR_CLAIM_MISSING,
  ERR_CLAIM_FAIL,
  ERR_GRANT_MISSING,
  ERR_GRANT_SCOPE,
  ERR_TIME_WINDOW
};

inline const char* reason_to_str(VerifyReason r) {
  switch (r) {
    case VerifyReason::OK: return "OK";
    case VerifyReason::ERR_SIG_PASS: return "ERR_SIG_PASS";
    case VerifyReason::ERR_AUD: return "ERR_AUD";
    case VerifyReason::ERR_NONCE: return "ERR_NONCE";
    case VerifyReason::ERR_REPLAY: return "ERR_REPLAY";
    case VerifyReason::ERR_EXPIRED: return "ERR_EXPIRED";
    case VerifyReason::ERR_STALE_POLICY: return "ERR_STALE_POLICY";
    case VerifyReason::ERR_ISSUER_UNTRUSTED: return "ERR_ISSUER_UNTRUSTED";
    case VerifyReason::ERR_CRED_SIG: return "ERR_CRED_SIG";
    case VerifyReason::ERR_HOLDER_MISMATCH: return "ERR_HOLDER_MISMATCH";
    case VerifyReason::ERR_CRED_EXPIRED: return "ERR_CRED_EXPIRED";
    case VerifyReason::ERR_REVOKED: return "ERR_REVOKED";
    case VerifyReason::ERR_CLAIM_INVALID: return "ERR_CLAIM_INVALID";
    case VerifyReason::ERR_CLAIM_MISSING: return "ERR_CLAIM_MISSING";
    case VerifyReason::ERR_CLAIM_FAIL: return "ERR_CLAIM_FAIL";
    case VerifyReason::ERR_GRANT_MISSING: return "ERR_GRANT_MISSING";
    case VerifyReason::ERR_GRANT_SCOPE: return "ERR_GRANT_SCOPE";
    case VerifyReason::ERR_TIME_WINDOW: return "ERR_TIME_WINDOW";
  }
  return "ERR_SIG_PASS";
}

// BLE GATT UUIDs (PART H2)
static constexpr const char* BLE_SERVICE_UUID = "7a1c0001-5b7e-4d2a-9c1e-0a7a57c0de01";
static constexpr const char* BLE_CHAR_CHALLENGE = "7a1c0002-5b7e-4d2a-9c1e-0a7a57c0de01";
static constexpr const char* BLE_CHAR_PASS      = "7a1c0003-5b7e-4d2a-9c1e-0a7a57c0de01";
static constexpr const char* BLE_CHAR_RESULT    = "7a1c0004-5b7e-4d2a-9c1e-0a7a57c0de01";

// Chunk framing flags: [seq:1][flags:1][payload <= MTU-5]
static constexpr uint8_t CHUNK_FLAG_FIRST = 0x01;
static constexpr uint8_t CHUNK_FLAG_LAST  = 0x02;

struct PolicyState {
  std::string device_id;
  uint32_t version = 0;
  int64_t issued_at = 0;
  int64_t revocation_issued_at = 0;
  int64_t offline_max_age_sec = 86400;
  uint32_t relay_pulse_ms = 3000;
  bool require_age_over_18 = true;
  std::string need_grant_group;
  std::vector<std::string> revoked_ids;
};

struct PassFields {
  std::string aud;
  std::string nonce;
  int64_t iat = 0;
  int64_t exp = 0;
  bool pass_sig_ok = false;
  bool creds_ok = true;
  bool issuer_trusted = true;
  bool holder_matches = true;
  bool cred_not_expired = true;
  std::vector<std::string> cred_ids;
  bool disclosures_valid = true;
  bool has_age_over_18 = false;
  bool age_over_18 = false;
  bool has_grant = false;
  bool grant_scope_ok = true;
  bool in_time_window = true;
};

/**
 * Pure PART D7 verification decision tree (mirrors packages/core/src/verify.ts).
 * Crypto signature verification runs via Monocypher Ed25519 + mbedtls SHA-256 on ESP32.
 */
inline VerifyReason evaluate_pass(
    const PassFields& pass,
    const std::string& expected_nonce,
    bool nonce_used,
    const PolicyState& policy,
    int64_t now_sec) {
  constexpr int64_t SKEW = 5;

  // 1. Pass signature
  if (!pass.pass_sig_ok) return VerifyReason::ERR_SIG_PASS;

  // Unknown clock fails closed with ERR_STALE_POLICY (per PART H2)
  if (now_sec <= 0) return VerifyReason::ERR_STALE_POLICY;

  // 2. Audience, nonce, replay, expiration
  if (pass.aud != policy.device_id) return VerifyReason::ERR_AUD;
  if (pass.nonce != expected_nonce) return VerifyReason::ERR_NONCE;
  if (nonce_used) return VerifyReason::ERR_REPLAY;
  if (pass.iat > pass.exp || now_sec < pass.iat - SKEW || now_sec > pass.exp + SKEW) {
    return VerifyReason::ERR_EXPIRED;
  }

  // 3. Policy & revocation freshness
  if (now_sec - policy.issued_at > policy.offline_max_age_sec ||
      now_sec - policy.revocation_issued_at > policy.offline_max_age_sec) {
    return VerifyReason::ERR_STALE_POLICY;
  }

  // 4. Credentials
  if (!pass.issuer_trusted) return VerifyReason::ERR_ISSUER_UNTRUSTED;
  if (!pass.creds_ok) return VerifyReason::ERR_CRED_SIG;
  if (!pass.holder_matches) return VerifyReason::ERR_HOLDER_MISMATCH;
  if (!pass.cred_not_expired) return VerifyReason::ERR_CRED_EXPIRED;
  for (const auto& id : pass.cred_ids) {
    for (const auto& rev : policy.revoked_ids) {
      if (id == rev) return VerifyReason::ERR_REVOKED;
    }
  }

  // 5. Selective disclosures & required claims
  if (!pass.disclosures_valid) return VerifyReason::ERR_CLAIM_INVALID;
  if (policy.require_age_over_18) {
    if (!pass.has_age_over_18) return VerifyReason::ERR_CLAIM_MISSING;
    if (!pass.age_over_18) return VerifyReason::ERR_CLAIM_FAIL;
  }

  // 6. Grant requirement
  if (!policy.need_grant_group.empty()) {
    if (!pass.has_grant) return VerifyReason::ERR_GRANT_MISSING;
    if (!pass.grant_scope_ok) return VerifyReason::ERR_GRANT_SCOPE;
  }

  // 7. Time window
  if (!pass.in_time_window) return VerifyReason::ERR_TIME_WINDOW;

  return VerifyReason::OK;
}

}  // namespace taptrust
