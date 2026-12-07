import { beforeEach, describe, expect, it, vi } from "vitest";

const db = { findOne: vi.fn(), delete: vi.fn() };
vi.mock("../../db/adapters", () => ({ getDB: () => db }));
vi.mock("../../db/empcloud", () => ({ findUserById: vi.fn(), findOrgById: vi.fn() }));
vi.mock("../email/email.service", () => ({ sendEmail: vi.fn() }));
vi.mock("../../utils/logger", () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { deleteLetter } from "./performance-letter.service";

describe("delete generated letter", () => {
  beforeEach(() => vi.clearAllMocks());
  it("deletes a letter only after checking its organization", async () => {
    db.findOne.mockResolvedValue({ id: "letter-1", organization_id: 7 });
    await deleteLetter(7, "letter-1");
    expect(db.findOne).toHaveBeenCalledWith("generated_performance_letters", { id: "letter-1", organization_id: 7 });
    expect(db.delete).toHaveBeenCalledWith("generated_performance_letters", "letter-1");
  });
  it("does not delete a missing or another organization's letter", async () => {
    db.findOne.mockResolvedValue(null);
    await expect(deleteLetter(7, "letter-1")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.delete).not.toHaveBeenCalled();
  });
});
