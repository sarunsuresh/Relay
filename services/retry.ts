const delays = [10, 30] as const;

// A timeout can follow a successful side effect. Only repeat explicit 5xx responses.
export function retryDelaySeconds(
  job: { retry_enabled: boolean; attempt_count: number; max_attempts: number },
  status: number | null,
) {
  if (!job.retry_enabled || job.attempt_count >= job.max_attempts) return null;
  if (status === null || status < 500 || status >= 600) return null;
  return delays[job.attempt_count - 1] ?? null;
}
