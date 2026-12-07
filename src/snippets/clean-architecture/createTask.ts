/*
 * One create-task flow in four circles. In a real project each section is its own folder, and an
 * import rule keeps source dependencies pointing inward (see golangci.yml for the Go version).
 *
 *   entities        Task, newTask             imports nothing
 *   use cases       CreateTask + its ports    imports entities
 *   adapters        controller, presenter,    imports use cases and entities
 *                   gateway (storage format)
 *   frameworks      the HTTP handler          imports everything, wires one request
 *
 * Control flows controller -> use case -> presenter, but the use case only names its own ports
 * (TaskGateway, CreateTaskOutputPort); the adapters implement them.
 */

// ---- entities ----------------------------------------------------------------------------------

export class EmptyTitleError extends Error {
  constructor() {
    super("title is required");
  }
}

export interface Task {
  readonly id: number;
  readonly title: string;
  readonly done: boolean;
}

export function newTask(title: string): Omit<Task, "id"> {
  const trimmed = title.trim();
  if (trimmed === "") throw new EmptyTitleError();
  return { title: trimmed, done: false };
}

// ---- use cases ---------------------------------------------------------------------------------

/** Request model: what crosses into the use case. */
export interface CreateTaskInput {
  readonly title: string;
}

/** Response model: what crosses out. Plain data, not the entity. */
export interface CreateTaskOutput {
  readonly id: number;
  readonly title: string;
  readonly done: boolean;
}

/** Output port, implemented by a presenter. */
export interface CreateTaskOutputPort {
  present(output: CreateTaskOutput): void;
  fail(error: Error): void;
}

/** Gateway port, implemented by a storage adapter. */
export interface TaskGateway {
  save(task: Omit<Task, "id">): Promise<Task>;
}

export class CreateTask {
  readonly #gateway: TaskGateway;
  readonly #presenter: CreateTaskOutputPort;

  constructor(gateway: TaskGateway, presenter: CreateTaskOutputPort) {
    this.#gateway = gateway;
    this.#presenter = presenter;
  }

  async execute(input: CreateTaskInput): Promise<void> {
    try {
      const task = await this.#gateway.save(newTask(input.title));
      this.#presenter.present({ id: task.id, title: task.title, done: task.done });
    } catch (error) {
      this.#presenter.fail(error as Error);
    }
  }
}

// ---- interface adapters ------------------------------------------------------------------------

/** Storage format: the row the database or file keeps. Never passed inward. */
export interface TaskRow {
  readonly id: number;
  readonly title: string;
  readonly is_done: 0 | 1;
}

const toRow = (task: Task): TaskRow => ({
  id: task.id,
  title: task.title,
  is_done: task.done ? 1 : 0,
});
const fromRow = (row: TaskRow): Task => ({ id: row.id, title: row.title, done: row.is_done === 1 });

/** Gateway adapter over an array of rows (a table, a file). */
export class RowGateway implements TaskGateway {
  readonly rows: TaskRow[] = [];

  async save(task: Omit<Task, "id">): Promise<Task> {
    const row = toRow({ ...task, id: this.rows.length + 1 });
    this.rows.push(row);
    return fromRow(row);
  }
}

/** Wire format of POST /tasks. */
export interface CreateTaskRequest {
  readonly title: string;
}

export const controller = (useCase: CreateTask) => (request: CreateTaskRequest) =>
  useCase.execute({ title: request.title });

export interface ViewModel {
  status: number;
  body: unknown;
}

export class JsonPresenter implements CreateTaskOutputPort {
  view: ViewModel = { status: 500, body: null };

  present(output: CreateTaskOutput): void {
    this.view = { status: 201, body: { id: output.id, title: output.title, done: output.done } };
  }

  fail(error: Error): void {
    this.view = { status: error instanceof EmptyTitleError ? 422 : 500, body: error.message };
  }
}

// ---- frameworks and drivers --------------------------------------------------------------------

/** A fetch-style handler: decode, wire one request through the circles, encode. */
export function handler(gateway: TaskGateway) {
  return async (request: Request): Promise<Response> => {
    const presenter = new JsonPresenter();
    await controller(new CreateTask(gateway, presenter))(
      (await request.json()) as CreateTaskRequest,
    );
    return Response.json(presenter.view.body, { status: presenter.view.status });
  };
}
