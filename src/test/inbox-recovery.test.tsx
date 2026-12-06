import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import InboxPage from "@/pages/InboxPage";

const mocks = vi.hoisted(() => ({ admin: false, rpc: vi.fn(), from: vi.fn(), invoke: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "test-user" } }) }));
vi.mock("@/components/DashboardLayout", () => ({ DashboardLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc, from: mocks.from, functions: { invoke: mocks.invoke } } }));

describe("recovered inbox authorization and safety", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.rpc.mockImplementation(() => Promise.resolve({ data: mocks.admin, error: null }));
    mocks.from.mockImplementation(() => ({ select: () => ({ order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }) }));
  });
  it("does not query inbox records for a non-admin", async () => {
    mocks.admin = false;
    render(<InboxPage />);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("has_role", { _user_id: "test-user", _role: "admin" }));
    await screen.findByText(/Administrator access is required/);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("allows an admin to read existing records without enabling outgoing calls", async () => {
    mocks.admin = true;
    render(<InboxPage />);
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith("telegram_inbox_messages"));
    expect(mocks.from).toHaveBeenCalledWith("telegram_sent_messages");
    expect(screen.getByRole("button", { name: /Get AI suggestions/ })).toBeDisabled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});