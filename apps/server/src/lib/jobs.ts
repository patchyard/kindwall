/**
 * Work that runs after the response is sent (emails, webhooks). Failures are reported, never
 * thrown at the person who sent the testimonial. Tests wait for `idle()`.
 */
export class Jobs {
  private readonly running = new Set<Promise<void>>();

  constructor(private readonly onError: (label: string, error: unknown) => void) {}

  run(label: string, work: () => Promise<unknown>): void {
    const job: Promise<void> = Promise.resolve()
      .then(work)
      .then(
        () => undefined,
        (error: unknown) => this.onError(label, error),
      )
      .finally(() => this.running.delete(job));
    this.running.add(job);
  }

  async idle(): Promise<void> {
    while (this.running.size > 0) await Promise.all([...this.running]);
  }
}
