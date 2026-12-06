-- Fill a cache-aside key only while this reader still holds its lease (Redis 7.4, EVAL).
-- KEYS[1]: the cached key. KEYS[2]: its lease key (lease:<key>), taken on the miss with
-- SET lease:<key> <token> NX PX <leaseMs>.
-- ARGV[1]: the reader's token. ARGV[2]: the value loaded from the database. ARGV[3]: TTL in ms.
-- The write path deletes the key and its lease after updating the database, so a reader that
-- loaded before that write finds no lease here and its old value is not stored (returns 0).
-- Redis runs the script atomically: no other command runs between the GET and the SET.
if redis.call("get", KEYS[2]) == ARGV[1] then
  redis.call("set", KEYS[1], ARGV[2], "PX", ARGV[3])
  redis.call("del", KEYS[2])
  return 1
end
return 0
