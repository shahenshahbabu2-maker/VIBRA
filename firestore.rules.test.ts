/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Intended for execution with @firebase/rules-unit-testing against a local Firestore emulator.
 */
export const DIRTY_DOZEN_CASES = [
  { name: '01_identity_spoofing_post', collection: 'posts', expected: 'PERMISSION_DENIED' },
  { name: '02_shadow_field_profile', collection: 'profiles', expected: 'PERMISSION_DENIED' },
  { name: '03_unverified_admin_email_spoof', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: '04_pii_blanket_read_users', collection: 'users', expected: 'PERMISSION_DENIED' },
  { name: '05_username_list_enumeration', collection: 'usernames', expected: 'PERMISSION_DENIED' },
  { name: '06_string_poisoning_caption', collection: 'posts', expected: 'PERMISSION_DENIED' },
  { name: '07_unbounded_array_media', collection: 'posts', expected: 'PERMISSION_DENIED' },
  { name: '08_spoofed_like_document_id', collection: 'posts/p1/likes', expected: 'PERMISSION_DENIED' },
  { name: '09_private_post_non_follower_read', collection: 'posts', expected: 'PERMISSION_DENIED' },
  { name: '10_conversation_eavesdropping', collection: 'conversations/c1/messages', expected: 'PERMISSION_DENIED' },
  { name: '11_terminal_follow_request_mutation', collection: 'follow_requests', expected: 'PERMISSION_DENIED' },
  { name: '12_client_timestamp_forgery', collection: 'posts', expected: 'PERMISSION_DENIED' },
] as const;
