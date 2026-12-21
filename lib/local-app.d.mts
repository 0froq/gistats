export interface LocalHandlerOptions {
  root?: string
  publicDir?: string
  dataRoot?: string
  cacheDir?: string
  token?: string
  endDate?: string
  now?: () => Date
  fetchRepoDaily?: (options: Record<string, unknown>) => Promise<unknown>
  fetchAvatar?: (url: string, init?: Record<string, unknown>) => Promise<Response>
}

export function createLocalHandler(
  options?: LocalHandlerOptions,
): (req: unknown, res: unknown) => Promise<void>

export function createLocalServer(options?: LocalHandlerOptions): unknown
