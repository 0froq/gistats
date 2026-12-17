export interface WorkerHandlerOptions {
  fetchImpl?: typeof fetch
  now?: () => Date
}

export function createWorkerHandler(
  options?: WorkerHandlerOptions,
): (request: Request, env?: Record<string, unknown>) => Promise<Response>
