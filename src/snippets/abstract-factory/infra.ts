/*
 * Abstract Factory in TypeScript. InfraFactory creates one family's products: a blob store for
 * uploads and a queue of jobs that point at them. Each product carries its family in its type,
 * so Uploads can't be built from a blob store of one family and a queue of another; the
 * compiler rejects the mix that this entry's lab shows failing at run time.
 */

export interface BlobStore<F extends string> {
  readonly family: F;
  put(key: string, data: string): void;
  get(key: string): string;
}

export interface Queue<F extends string> {
  readonly family: F;
  send(key: string): void;
  receive(): string | undefined;
}

/** The abstract factory: one operation per kind of product. */
export interface InfraFactory<F extends string> {
  readonly family: F;
  blobStore(): BlobStore<F>;
  queue(): Queue<F>;
}

/** The client: it uses only the product interfaces. */
export class Uploads<F extends string> {
  constructor(
    private readonly blob: BlobStore<F>,
    // NoInfer: F comes from the blob store, so a queue of another family is a type error.
    private readonly jobs: Queue<NoInfer<F>>,
  ) {}

  upload(key: string, data: string): void {
    this.blob.put(key, data);
    this.jobs.send(key);
  }

  /** Takes one job and reads its file; undefined when the queue is empty. */
  work(): string | undefined {
    const key = this.jobs.receive();
    return key === undefined ? undefined : this.blob.get(key);
  }
}

export function uploadsFrom<F extends string>(factory: InfraFactory<F>): Uploads<F> {
  return new Uploads(factory.blobStore(), factory.queue());
}

/** Stands in for the shared cloud services: every host that holds it sees the same data. */
export class Endpoint {
  readonly objects = new Map<string, string>();
  readonly messages: string[] = [];
}

/** The cloud family: both products talk to the shared endpoint. */
export function cloudFamily(endpoint: Endpoint): InfraFactory<"cloud"> {
  return {
    family: "cloud",
    blobStore: () => ({
      family: "cloud",
      put: (key, data) => void endpoint.objects.set(key, data),
      get: (key) => {
        const data = endpoint.objects.get(key);
        if (data === undefined) throw new Error(`cloud: ${key} not found`);
        return data;
      },
    }),
    queue: () => ({
      family: "cloud",
      send: (key) => void endpoint.messages.push(key),
      receive: () => endpoint.messages.shift(),
    }),
  };
}

/** The local family: both products live on one host. */
export function localFamily(): InfraFactory<"local"> {
  const files = new Map<string, string>();
  const spool: string[] = [];
  return {
    family: "local",
    blobStore: () => ({
      family: "local",
      put: (key, data) => void files.set(key, data),
      get: (key) => {
        const data = files.get(key);
        if (data === undefined) throw new Error(`local: ${key} not found`);
        return data;
      },
    }),
    queue: () => ({
      family: "local",
      send: (key) => void spool.push(key),
      receive: () => spool.shift(),
    }),
  };
}
