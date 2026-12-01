/**
 * Dead-letter queue on Amazon SQS: the queue itself moves a message that keeps failing to the
 * dead-letter queue once it has been received maxReceiveCount times (the redrive policy in
 * orders-queue.yaml). The consumer only has to leave a failed message undeleted and log enough to
 * find it later, because the moved message carries its body and attributes but not the error.
 *
 * FifoQueue below is an in-memory model of the SQS FIFO rules the pattern depends on, for tests
 * and the simulation. Production code calls ReceiveMessage, DeleteMessage and
 * StartMessageMoveTask through the AWS SDK instead.
 * https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
 */

export interface RedrivePolicy {
  readonly deadLetterTarget: FifoQueue;
  /** Receives allowed before the move, 1 to 1,000. */
  readonly maxReceiveCount: number;
}

export interface QueueMessage {
  readonly messageId: string;
  readonly body: string;
  readonly messageGroupId: string;
  /** ApproximateReceiveCount. */
  readonly receiveCount: number;
  /** Enqueue time. A FIFO dead-letter queue resets it on the move. */
  readonly sentAt: number;
  /** Set on a message the redrive policy moved: where it came from. */
  readonly deadLetterQueueSource?: string;
}

interface Stored extends Omit<QueueMessage, "receiveCount"> {
  receiveCount: number;
  /** In flight (received, not deleted) until this time; 0 when visible. */
  invisibleUntil: number;
  receiptHandle: string | undefined;
}

export interface ReceiveResult {
  /** Absent when no message group has a visible message. */
  readonly received?: { readonly message: QueueMessage; readonly receiptHandle: string };
  /** Messages the redrive policy moved to the dead-letter queue during this receive. */
  readonly movedToDeadLetter: readonly QueueMessage[];
}

/**
 * The SQS FIFO behavior this pattern relies on:
 * - Within a message group, messages are returned in order, and none is returned while an
 *   earlier one is in flight. A failed message blocks its group until it is deleted, moved or
 *   expires.
 * - A received message that isn't deleted becomes visible again after the visibility timeout.
 * - With a redrive policy, a message already received maxReceiveCount times is moved to the
 *   dead-letter queue the next time it would be received, and its group moves on.
 */
export class FifoQueue {
  private readonly stored: Stored[] = [];
  private nextId = 1;
  private nextHandle = 1;

  constructor(
    readonly name: string,
    readonly visibilityTimeoutMs: number,
    readonly redrivePolicy?: RedrivePolicy,
  ) {}

  send(body: string, messageGroupId: string, now: number): string {
    return this.enqueue({ body, messageGroupId, sentAt: now });
  }

  /** ReceiveMessage with MaxNumberOfMessages=1. */
  receive(now: number): ReceiveResult {
    const moved: QueueMessage[] = [];
    const blocked = new Set<string>();
    for (const message of [...this.stored]) {
      if (blocked.has(message.messageGroupId)) continue;
      // The first undeleted message of each group decides for the whole group.
      blocked.add(message.messageGroupId);
      if (message.invisibleUntil > now) continue;
      const policy = this.redrivePolicy;
      if (policy && message.receiveCount >= policy.maxReceiveCount) {
        this.remove(message);
        // The dead-letter copy starts with receiveCount 0 here. Whether SQS carries
        // ApproximateReceiveCount over to the dead-letter queue is not modeled: nothing reads it.
        policy.deadLetterTarget.enqueue({
          body: message.body,
          messageGroupId: message.messageGroupId,
          // FIFO dead-letter queues reset the enqueue timestamp.
          sentAt: now,
          deadLetterQueueSource: this.name,
        });
        moved.push(snapshot(message));
        blocked.delete(message.messageGroupId);
        continue;
      }
      message.receiveCount += 1;
      message.invisibleUntil = now + this.visibilityTimeoutMs;
      message.receiptHandle = `rh-${this.nextHandle++}`;
      return {
        received: { message: snapshot(message), receiptHandle: message.receiptHandle },
        movedToDeadLetter: moved,
      };
    }
    return { movedToDeadLetter: moved };
  }

  /** DeleteMessage. A stale receipt handle (the message was received again since) is ignored. */
  delete(receiptHandle: string): boolean {
    const message = this.stored.find((stored) => stored.receiptHandle === receiptHandle);
    if (!message) return false;
    this.remove(message);
    return true;
  }

  /** ApproximateNumberOfMessagesVisible: the metric to alarm on for a dead-letter queue. */
  visibleCount(now: number): number {
    return this.stored.filter((message) => message.invisibleUntil <= now).length;
  }

  /** Undeleted messages in order, with whether each is in flight at `now`. */
  messages(now: number): readonly (QueueMessage & { readonly inFlight: boolean })[] {
    return this.stored.map((message) => ({
      ...snapshot(message),
      inFlight: message.invisibleUntil > now,
    }));
  }

  /**
   * StartMessageMoveTask from this (dead-letter) queue to `destination`, oldest first. SQS treats
   * redriven messages as new messages with a new message id and enqueue time; the model also
   * starts their receive count at 0. They land behind whatever the destination already holds.
   */
  startMessageMoveTask(destination: FifoQueue, now: number): readonly string[] {
    const ids: string[] = [];
    for (const message of [...this.stored]) {
      this.remove(message);
      ids.push(destination.send(message.body, message.messageGroupId, now));
    }
    return ids;
  }

  private enqueue(fields: {
    body: string;
    messageGroupId: string;
    sentAt: number;
    deadLetterQueueSource?: string;
  }): string {
    const messageId = `${this.name}#${this.nextId++}`;
    this.stored.push({
      ...fields,
      messageId,
      receiveCount: 0,
      invisibleUntil: 0,
      receiptHandle: undefined,
    });
    return messageId;
  }

  private remove(message: Stored): void {
    this.stored.splice(this.stored.indexOf(message), 1);
  }
}

function snapshot(message: Stored): QueueMessage {
  return {
    messageId: message.messageId,
    body: message.body,
    messageGroupId: message.messageGroupId,
    receiveCount: message.receiveCount,
    sentAt: message.sentAt,
    ...(message.deadLetterQueueSource === undefined
      ? {}
      : { deadLetterQueueSource: message.deadLetterQueueSource }),
  };
}

/* ---------- The consumer ---------- */

export type PollResult = "empty" | "processed" | "failed";

/** What to log for a failed attempt: the moved message won't carry the error. */
export interface FailedAttempt {
  readonly messageId: string;
  readonly messageGroupId: string;
  readonly receiveCount: number;
  readonly error: string;
}

/**
 * One ReceiveMessage round. On success the message is deleted. On failure it is left alone: it
 * comes back after the visibility timeout, and the redrive policy moves it after
 * maxReceiveCount receives. The failure is logged with the message id so the dead-lettered
 * message can be matched with its errors.
 */
export async function pollOnce(
  queue: FifoQueue,
  handle: (body: string) => Promise<void>,
  now: number,
  logFailure: (attempt: FailedAttempt) => void,
): Promise<{ result: PollResult; received?: QueueMessage; moved: readonly QueueMessage[] }> {
  const { received, movedToDeadLetter: moved } = queue.receive(now);
  if (!received) return { result: "empty", moved };
  const { message, receiptHandle } = received;
  try {
    await handle(message.body);
    queue.delete(receiptHandle);
    return { result: "processed", received: message, moved };
  } catch (error) {
    logFailure({
      messageId: message.messageId,
      messageGroupId: message.messageGroupId,
      receiveCount: message.receiveCount,
      error: error instanceof Error ? error.message : String(error),
    });
    return { result: "failed", received: message, moved };
  }
}
