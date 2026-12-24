#include <unity.h>
#include "taptrust_verify.h"

using namespace taptrust;

static PolicyState make_base_policy() {
  PolicyState p;
  p.device_id = "dev_hostel_gate";
  p.version = 7;
  p.issued_at = 1781504940;
  p.revocation_issued_at = 1781504940;
  p.offline_max_age_sec = 86400;
  p.require_age_over_18 = true;
  p.need_grant_group = "hostel-a";
  return p;
}

static PassFields make_valid_pass() {
  PassFields f;
  f.aud = "dev_hostel_gate";
  f.nonce = "dGVzdC1ub25jZS0xMjM0NQ";
  f.iat = 1781504995;
  f.exp = 1781505025;
  f.pass_sig_ok = true;
  f.creds_ok = true;
  f.issuer_trusted = true;
  f.holder_matches = true;
  f.cred_not_expired = true;
  f.cred_ids = {"cred-id-aarav-001", "cred-grant-hostel-001"};
  f.disclosures_valid = true;
  f.has_age_over_18 = true;
  f.age_over_18 = true;
  f.has_grant = true;
  f.grant_scope_ok = true;
  f.in_time_window = true;
  return f;
}

void test_valid_pass() {
  TEST_ASSERT_EQUAL(VerifyReason::OK,
    evaluate_pass(make_valid_pass(), "dGVzdC1ub25jZS0xMjM0NQ", false, make_base_policy(), 1781505000));
}

void test_sig_fail() {
  auto f = make_valid_pass();
  f.pass_sig_ok = false;
  TEST_ASSERT_EQUAL(VerifyReason::ERR_SIG_PASS,
    evaluate_pass(f, "dGVzdC1ub25jZS0xMjM0NQ", false, make_base_policy(), 1781505000));
}

void test_replay() {
  TEST_ASSERT_EQUAL(VerifyReason::ERR_REPLAY,
    evaluate_pass(make_valid_pass(), "dGVzdC1ub25jZS0xMjM0NQ", true, make_base_policy(), 1781505000));
}

void test_revoked() {
  auto p = make_base_policy();
  p.revoked_ids = {"cred-grant-hostel-001"};
  TEST_ASSERT_EQUAL(VerifyReason::ERR_REVOKED,
    evaluate_pass(make_valid_pass(), "dGVzdC1ub25jZS0xMjM0NQ", false, p, 1781505000));
}

void test_minor_denied() {
  auto f = make_valid_pass();
  f.age_over_18 = false;
  TEST_ASSERT_EQUAL(VerifyReason::ERR_CLAIM_FAIL,
    evaluate_pass(f, "dGVzdC1ub25jZS0xMjM0NQ", false, make_base_policy(), 1781505000));
}

void test_stale_policy_and_unknown_time() {
  auto p = make_base_policy();
  p.issued_at = 1781400000;
  TEST_ASSERT_EQUAL(VerifyReason::ERR_STALE_POLICY,
    evaluate_pass(make_valid_pass(), "dGVzdC1ub25jZS0xMjM0NQ", false, p, 1781505000));
  TEST_ASSERT_EQUAL(VerifyReason::ERR_STALE_POLICY,
    evaluate_pass(make_valid_pass(), "dGVzdC1ub25jZS0xMjM0NQ", false, make_base_policy(), 0));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_valid_pass);
  RUN_TEST(test_sig_fail);
  RUN_TEST(test_replay);
  RUN_TEST(test_revoked);
  RUN_TEST(test_minor_denied);
  RUN_TEST(test_stale_policy_and_unknown_time);
  return UNITY_END();
}
