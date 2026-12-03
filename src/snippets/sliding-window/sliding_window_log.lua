-- Sliding window log in Redis: one sorted set per client key, scored by request time (ms).
-- Redis runs a script atomically, so replicas sharing the key can't both take the last slot.
--
--   EVALSHA <sha> 1 ratelimit:{client} <now_ms> <window_ms> <limit> <request_id>
--   returns {1, 0} when the request passes, {0, retry_after_ms} when it doesn't.
--
-- now_ms comes from the caller so every replica uses the same kind of clock; reading
-- redis.call('TIME') here instead also works on Redis 5 and later (effects replication).
-- Only passed requests are added, like slidingWindow.ts. Adding rejected ones too (ZADD before
-- the check) keeps a client that ignores 429 blocked for as long as it keeps sending.

local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])

-- Drop entries at or before now - window; what is left is the last window.
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)

if count + 1 > limit then
  -- Room opens when the entry that has to leave falls out of the window.
  local leaving = redis.call('ZRANGE', key, count - limit, count - limit, 'WITHSCORES')
  return {0, tonumber(leaving[2]) + window - now}
end

redis.call('ZADD', key, now, ARGV[4])
-- The key holds nothing older than one window, so it can expire after one window of silence.
redis.call('PEXPIRE', key, window)
return {1, 0}
