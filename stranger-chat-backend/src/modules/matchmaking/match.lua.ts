export const CLAIM_OR_ENQUEUE_LUA = `
local queueKey = KEYS[1]
local reqActiveKey = KEYS[2]
local reqMetaKey = KEYS[3]
local reqBlockKey = KEYS[4]

local guestId = ARGV[1]
local mode = ARGV[2]
local reqInterestsJson = ARGV[3]
local nowMs = tonumber(ARGV[4])
local metaTtl = tonumber(ARGV[5])

local existingConv = redis.call('GET', reqActiveKey)
if existingConv then
  return {'ALREADY_MATCHED', existingConv}
end

redis.call('ZREM', queueKey, guestId)

local reqInterests = cjson.decode(reqInterestsJson)
local reqInterestSet = {}
for _, tag in ipairs(reqInterests) do
  reqInterestSet[tag] = true
end

local candidates = redis.call('ZRANGE', queueKey, 0, 99)
local bestId = nil
local bestOverlapCount = 0
local bestShared = {}
local fallbackId = nil

for _, candId in ipairs(candidates) do
  if candId ~= guestId then
    local candActiveKey = 'sc:match:active:' .. candId
    local candMetaKey = 'sc:match:meta:' .. candId
    local candBlockKey = 'sc:blocks:' .. candId

    local candActive = redis.call('GET', candActiveKey)
    local candMetaExists = redis.call('EXISTS', candMetaKey)

    if candActive or candMetaExists == 0 then
      redis.call('ZREM', queueKey, candId)
    else
      local blockedByReq = redis.call('SISMEMBER', reqBlockKey, candId)
      local blockedByCand = redis.call('SISMEMBER', candBlockKey, guestId)

      if blockedByReq == 0 and blockedByCand == 0 then
        if not fallbackId then fallbackId = candId end
        local candInterestsRaw = redis.call('HGET', candMetaKey, 'interests')
        if candInterestsRaw and candInterestsRaw ~= '' then
          local candInterests = cjson.decode(candInterestsRaw)
          local shared = {}
          for _, tag in ipairs(candInterests) do
            if reqInterestSet[tag] then table.insert(shared, tag) end
          end
          if #shared > bestOverlapCount then
            bestOverlapCount = #shared
            bestId = candId
            bestShared = shared
          end
        end
      end
    end
  end
end

local chosenId = bestId or fallbackId
local sharedResult = bestId and bestShared or {}

if chosenId then
  local chosenMetaKey = 'sc:match:meta:' .. chosenId
  local chosenActiveKey = 'sc:match:active:' .. chosenId
  redis.call('ZREM', queueKey, chosenId)
  redis.call('DEL', chosenMetaKey)
  redis.call('DEL', reqMetaKey)
  redis.call('SET', reqActiveKey, 'pending', 'EX', 30)
  redis.call('SET', chosenActiveKey, 'pending', 'EX', 30)
  return {'MATCHED', chosenId, cjson.encode(sharedResult)}
end

redis.call('ZADD', queueKey, nowMs, guestId)
redis.call('HSET', reqMetaKey, 'mode', mode, 'interests', reqInterestsJson, 'enqueuedAt', tostring(nowMs))
redis.call('EXPIRE', reqMetaKey, metaTtl)
local queueSize = redis.call('ZCARD', queueKey)
return {'WAITING', tostring(queueSize)}
`;

export const CANCEL_MATCH_LUA = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
redis.call('DEL', KEYS[3])
return 1
`;