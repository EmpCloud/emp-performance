import { afterEach, describe, expect, it, vi } from "vitest";
import { rateLimit } from "./rate-limit.middleware";
function request(limiter: ReturnType<typeof rateLimit>) {
  const next = vi.fn();
  const res: any = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  limiter({ ip: "127.0.0.1" } as any, res, next);
  return { next, res };
}
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("rate limits", () => {
  it("keeps login and API windows independent", () => {
    vi.stubEnv("RATE_LIMIT_DISABLED", "false");
    const api = rateLimit({ max: 3, windowMs: 1000 });
    const auth = rateLimit({ max: 1, windowMs: 10000 });
    expect(request(api).next).toHaveBeenCalledOnce();
    expect(request(auth).next).toHaveBeenCalledOnce();
    expect(request(auth).res.status).toHaveBeenCalledWith(429);
    expect(request(api).next).toHaveBeenCalledOnce();
  });
  it("resets at the exact window boundary and includes retry headers", () => {
    vi.stubEnv("RATE_LIMIT_DISABLED", "false");
    vi.useFakeTimers();
    const limiter = rateLimit({ max: 1, windowMs: 1000 });
    request(limiter);
    expect(request(limiter).res.setHeader).toHaveBeenCalledWith("Retry-After", 1);
    vi.advanceTimersByTime(1000);
    expect(request(limiter).next).toHaveBeenCalledOnce();
  });
  it("cannot be disabled in production", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("RATE_LIMIT_DISABLED", "true");
    const limiter = rateLimit({ max: 1, windowMs: 1000 });
    request(limiter);
    expect(request(limiter).res.status).toHaveBeenCalledWith(429);
  });
});
