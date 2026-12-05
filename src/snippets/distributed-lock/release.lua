-- Release a Redis lock only while it still holds this client's value.
-- KEYS[1]: the lock key, ARGV[1]: the random value the client set with SET key value NX PX ttl.
-- Returns 1 when it deleted the key, 0 when the key expired or another client holds it now.
-- Redis 8.4 and later can do the same with DELEX key IFEQ value.
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
