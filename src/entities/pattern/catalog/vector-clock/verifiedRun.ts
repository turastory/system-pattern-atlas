// Rows copied from the recorded Riak KV run in evidence/verify/vector-clock/results.tsv
// (research/verify/vector-clock/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file. `vclock` is the X-Riak-Vclock header decoded into actor:counter pairs,
// the actor shown as the first 6 hex digits of its id.

export interface RiakStep {
  readonly step: string;
  readonly case: "siblings" | "lww";
  readonly actor: string;
  readonly statement: string;
  readonly status: string;
  readonly value: string;
  readonly vclock: string;
}

export const RIAK_RUN = {
  date: "2026-12-04",
  image: "basho/riak-kv:latest",
  version: "2.2.3",
  steps: [
    {
      step: "0",
      case: "siblings",
      actor: "setup",
      statement: "bucket type carts",
      status: "200",
      value: "allow_mult=true dvv_enabled=false last_write_wins=false",
      vclock: "",
    },
    {
      step: "1",
      case: "siblings",
      actor: "setup",
      statement: 'PUT "milk"',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "2",
      case: "siblings",
      actor: "Alice, Bob",
      statement: "GET",
      status: "200",
      value: "milk",
      vclock: "566304:1",
    },
    {
      step: "3",
      case: "siblings",
      actor: "Alice",
      statement: 'PUT "milk,eggs" with that vclock',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "4",
      case: "siblings",
      actor: "Bob",
      statement: 'PUT "milk,bread" with that vclock',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "5",
      case: "siblings",
      actor: "Carol",
      statement: "GET",
      status: "300",
      value: "milk,bread | milk,eggs",
      vclock: "566304:3",
    },
    {
      step: "6",
      case: "siblings",
      actor: "Carol",
      statement: 'PUT "milk,eggs,bread" with the siblings\' vclock',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "7",
      case: "siblings",
      actor: "Carol",
      statement: "GET",
      status: "200",
      value: "milk,eggs,bread",
      vclock: "566304:4",
    },
    {
      step: "8",
      case: "lww",
      actor: "setup",
      statement: "bucket type plain",
      status: "200",
      value: "allow_mult=false dvv_enabled=true last_write_wins=false",
      vclock: "",
    },
    {
      step: "9",
      case: "lww",
      actor: "setup",
      statement: 'PUT "milk"',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "10",
      case: "lww",
      actor: "Alice, Bob",
      statement: "GET",
      status: "200",
      value: "milk",
      vclock: "566304:1",
    },
    {
      step: "11",
      case: "lww",
      actor: "Alice",
      statement: 'PUT "milk,eggs" with that vclock',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "12",
      case: "lww",
      actor: "Bob",
      statement: 'PUT "milk,bread" with that vclock',
      status: "204",
      value: "",
      vclock: "",
    },
    {
      step: "13",
      case: "lww",
      actor: "Carol",
      statement: "GET",
      status: "200",
      value: "milk,bread",
      vclock: "566304:3",
    },
  ] satisfies readonly RiakStep[],
} as const;

export function recordedStep(step: string): RiakStep {
  const found: RiakStep | undefined = RIAK_RUN.steps.find((item) => item.step === step);
  if (!found) throw new Error(`no recorded step ${step}`);
  return found;
}
