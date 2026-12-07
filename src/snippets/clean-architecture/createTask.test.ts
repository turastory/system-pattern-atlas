import { describe, expect, it } from "vitest";

import {
  CreateTask,
  EmptyTitleError,
  handler,
  newTask,
  RowGateway,
  type CreateTaskOutput,
  type CreateTaskOutputPort,
  type Task,
  type TaskGateway,
} from "@/snippets/clean-architecture/createTask";

class Spy implements CreateTaskOutputPort {
  output?: CreateTaskOutput;
  error?: Error;
  present(output: CreateTaskOutput) {
    this.output = output;
  }
  fail(error: Error) {
    this.error = error;
  }
}

const memory = (): TaskGateway & { saved: Task[] } => {
  const saved: Task[] = [];
  return {
    saved,
    async save(task) {
      const stored = { ...task, id: saved.length + 1 };
      saved.push(stored);
      return stored;
    },
  };
};

const post = (title: string) =>
  new Request("http://tasks.test/tasks", { method: "POST", body: JSON.stringify({ title }) });

describe("clean-architecture createTask.ts", () => {
  it("keeps the rule in the entity", () => {
    expect(newTask(" write ")).toEqual({ title: "write", done: false });
    expect(() => newTask(" ")).toThrow(EmptyTitleError);
  });

  it("tests the use case with a fake gateway and a spy presenter", async () => {
    const gateway = memory();
    const spy = new Spy();
    await new CreateTask(gateway, spy).execute({ title: " write " });
    expect(spy.output).toEqual({ id: 1, title: "write", done: false });
    const blank = new Spy();
    await new CreateTask(gateway, blank).execute({ title: " " });
    expect(blank.error).toBeInstanceOf(EmptyTitleError);
    expect(gateway.saved).toHaveLength(1);
  });

  it("keeps the storage row format inside the gateway adapter", async () => {
    const gateway = new RowGateway();
    expect(await gateway.save({ title: "write", done: false })).toEqual({
      id: 1,
      title: "write",
      done: false,
    });
    expect(gateway.rows).toEqual([{ id: 1, title: "write", is_done: 0 }]);
  });

  it("serves POST /tasks through every circle", async () => {
    const handle = handler(new RowGateway());
    const created = await handle(post("write"));
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ id: 1, title: "write", done: false });
    const blank = await handle(post(" "));
    expect(blank.status).toBe(422);
    expect(await blank.json()).toBe("title is required");
  });
});
