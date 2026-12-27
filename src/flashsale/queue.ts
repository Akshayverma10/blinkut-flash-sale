
import { randomUUID } from "crypto";
import { redisClient } from "../database/redis";

export interface QueueEntry {
  customerId: string;
  queueToken: string;
  position: number;
  status: "WAITING" | "ADMITTED";
  joinedAt: string;
}

const MAX_ACTIVE_CUSTOMERS = 5;

const WAITING_QUEUE_KEY = "blinkut:flashsale:waiting";
const ADMITTED_KEY = "blinkut:flashsale:admitted";
const CUSTOMER_KEY = "blinkut:flashsale:customers";
const ENTRIES_KEY = "blinkut:flashsale:entries";

const JOIN_SCRIPT = `
local customerId = ARGV[1]
local queueToken = ARGV[2]
local joinedAt = ARGV[3]
local maxActive = tonumber(ARGV[4])

local existingToken = redis.call("HGET", KEYS[3], customerId)

if existingToken then
    local existing = redis.call("HGET", KEYS[4], existingToken)

    if existing then
        local entry = cjson.decode(existing)

        if entry.status == "ADMITTED" then
            if redis.call("HEXISTS", KEYS[2], existingToken) == 1 then
                entry.position = 0
                return cjson.encode(entry)
            end
        elseif entry.status == "WAITING" then
            local waiting = redis.call("LRANGE", KEYS[1], 0, -1)

            for i, item in ipairs(waiting) do
                local queued = cjson.decode(item)

                if queued.queueToken == existingToken then
                    entry.position = i
                    return cjson.encode(entry)
                end
            end
        end
    end

    redis.call("HDEL", KEYS[3], customerId)
    redis.call("HDEL", KEYS[4], existingToken)
end

local entry = {
    customerId = customerId,
    queueToken = queueToken,
    position = 0,
    status = "WAITING",
    joinedAt = joinedAt
}

local activeCount = redis.call("HLEN", KEYS[2])

if activeCount < maxActive then
    entry.status = "ADMITTED"
    entry.position = 0
    redis.call("HSET", KEYS[2], queueToken, cjson.encode(entry))
else
    redis.call("RPUSH", KEYS[1], cjson.encode(entry))
    entry.position = redis.call("LLEN", KEYS[1])
end

redis.call("HSET", KEYS[3], customerId, queueToken)
redis.call("HSET", KEYS[4], queueToken, cjson.encode(entry))

return cjson.encode(entry)
`;

const COMPLETE_SCRIPT = `
local queueToken = ARGV[1]
local customer = redis.call("HGET", KEYS[2], queueToken)

if not customer then
    return "NOT_FOUND"
end

local completedEntry = cjson.decode(customer)

redis.call("HDEL", KEYS[2], queueToken)
redis.call("HDEL", KEYS[3], completedEntry.customerId)
redis.call("HDEL", KEYS[4], queueToken)

local waiting = redis.call("LPOP", KEYS[1])
local promoted = nil

if waiting then
    promoted = cjson.decode(waiting)
    promoted.status = "ADMITTED"
    promoted.position = 0

    redis.call("HSET", KEYS[2], promoted.queueToken, cjson.encode(promoted))
    redis.call("HSET", KEYS[4], promoted.queueToken, cjson.encode(promoted))
end

return cjson.encode({
    completed = true,
    promoted = promoted
})
`;

const RESET_SCRIPT = `
redis.call("DEL", KEYS[1])
redis.call("DEL", KEYS[2])
redis.call("DEL", KEYS[3])
redis.call("DEL", KEYS[4])
return 1
`;

export async function joinQueue(customerId: string): Promise<QueueEntry> {
  const queueToken = randomUUID();
  const joinedAt = new Date().toISOString();

  const result = await redisClient.eval(JOIN_SCRIPT, {
    keys: [WAITING_QUEUE_KEY, ADMITTED_KEY, CUSTOMER_KEY, ENTRIES_KEY],
    arguments: [
      customerId,
      queueToken,
      joinedAt,
      String(MAX_ACTIVE_CUSTOMERS)
    ]
  });

  return JSON.parse(String(result)) as QueueEntry;
}

export async function getQueueStatus(
  queueToken: string
): Promise<QueueEntry | null> {
  const admitted = await redisClient.hGet(ADMITTED_KEY, queueToken);

  if (admitted) {
    return JSON.parse(admitted) as QueueEntry;
  }

  const entry = await redisClient.hGet(ENTRIES_KEY, queueToken);

  if (!entry) {
    return null;
  }

  const customer = JSON.parse(entry) as QueueEntry;

  const waiting = await redisClient.lRange(WAITING_QUEUE_KEY, 0, -1);

  const index = waiting.findIndex((item) => {
    const parsed = JSON.parse(item);
    return parsed.queueToken === queueToken;
  });

  if (index === -1) {
    return null;
  }

  return {
    ...customer,
    status: "WAITING",
    position: index + 1
  };
}

export async function completeQueueSession(
  queueToken: string
): Promise<boolean> {
  const result = await redisClient.eval(COMPLETE_SCRIPT, {
    keys: [WAITING_QUEUE_KEY, ADMITTED_KEY, CUSTOMER_KEY, ENTRIES_KEY],
    arguments: [queueToken]
  });

  if (String(result) === "NOT_FOUND") {
    return false;
  }

  const completion = JSON.parse(String(result));

  if (completion.promoted) {
    console.log(
      `Customer admitted to flash sale: ${completion.promoted.customerId}`
    );
  }

  console.log("Flash sale session completed");
  return true;
}

export async function resetQueue(): Promise<void> {
  await redisClient.eval(RESET_SCRIPT, {
    keys: [WAITING_QUEUE_KEY, ADMITTED_KEY, CUSTOMER_KEY, ENTRIES_KEY],
    arguments: []
  });

  console.log("Flash sale queue reset");
}

export async function getQueueStats() {
  return {
    waiting: await redisClient.lLen(WAITING_QUEUE_KEY),
    admitted: await redisClient.hLen(ADMITTED_KEY),
    maxActiveCustomers: MAX_ACTIVE_CUSTOMERS
  };
}
