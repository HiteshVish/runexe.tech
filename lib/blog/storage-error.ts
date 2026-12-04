/** Safe message for editors. Details stay in the server log. */
export class StorageError extends Error {
  constructor(message = "The blog could not be saved. Try again.") {
    super(message);
    this.name = "StorageError";
  }
}

export function storageErrorMessage(err: unknown): string | null {
  return err instanceof StorageError ? err.message : null;
}
