// Share only overlapping requests. The next manual refresh always makes a new request.
export function sharePendingRequest<T>(load: (account: string) => Promise<T>) {
  const pending = new Map<string, Promise<T>>();
  return (account: string) => {
    const current = pending.get(account);
    if (current) return current;
    const request = Promise.resolve()
      .then(() => load(account))
      .finally(() => {
        pending.delete(account);
      });
    pending.set(account, request);
    return request;
  };
}
