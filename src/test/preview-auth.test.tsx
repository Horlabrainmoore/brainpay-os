import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { brokeredPreviewStorage } from '@/integrations/supabase/previewAuthStorage';

const projectId = '11111111-2222-3333-4444-555555555555';
const editor = 'https://lovable.dev';
const sessionKey = 'sb-test-project-auth-token';
const session = JSON.stringify({
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'test-user' },
});

function frame(hostname: string, postMessage = vi.fn(), origin = editor) {
  vi.stubGlobal('location', { ...window.location, hostname, ancestorOrigins: [origin] });
  vi.stubGlobal('parent', { postMessage });
  return postMessage;
}

async function loadClient(ref = 'test-project') {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proxy.example.test');
  vi.stubEnv('VITE_SUPABASE_PROJECT_ID', ref);
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-key');
  vi.stubGlobal('BroadcastChannel', undefined);
  const { supabase } = await import('@/integrations/supabase/client');
  await supabase.auth.stopAutoRefresh();
  return supabase;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('restores the original project session on a non-preview page after an API hostname change', async () => {
  localStorage.setItem(sessionKey, session);
  const supabase = await loadClient();
  expect((await supabase.auth.getSession()).data.session?.user.id).toBe('test-user');
});

it('redirects a mounted protected route when a broker read observes a session tombstone', async () => {
  let brokerValue = session;
  frame(`live--${projectId}-thr-demo.lovableproject.com`, vi.fn(({ requestId }) => {
    queueMicrotask(() => window.dispatchEvent(new MessageEvent('message', {
      origin: editor,
      data: { type: 'lovable-preview-auth:result', requestId, ok: true, value: brokerValue },
    })));
  }));
  const supabase = await loadClient('preview-project');
  const previewSessionKey = 'sb-preview-project-auth-token';
  const { AuthProvider } = await import('@/hooks/useAuth');
  const { ProtectedRoute } = await import('@/components/ProtectedRoute');
  render(
    <MemoryRouter initialEntries={['/private']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          <Route path="/private" element={<ProtectedRoute>Private page</ProtectedRoute>} />
          <Route path="/auth" element={<div>Sign in page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByText('Private page')).toBeInTheDocument();
  expect(localStorage.getItem(previewSessionKey)).toBe(session);

  brokerValue = '';
  await act(async () => {
    expect((await supabase.auth.getSession()).data.session).toBeNull();
  });

  expect(screen.getByText('Sign in page')).toBeInTheDocument();
  expect(localStorage.getItem(previewSessionKey)).toBeNull();
});

it('falls back after one unanswered live broker request and skips the timeout on later reads', async () => {
  vi.useFakeTimers();
  const postMessage = frame(`live--${projectId}-thr_demo.lovableproject.com`);
  const storage = brokeredPreviewStorage()!;
  localStorage.setItem(sessionKey, session);

  const firstRead = storage.getItem(sessionKey);
  await vi.advanceTimersByTimeAsync(2000);
  await expect(firstRead).resolves.toBe(session);

  localStorage.removeItem(sessionKey);
  await expect(storage.getItem(sessionKey)).resolves.toBeNull();
  expect(postMessage).toHaveBeenCalledTimes(1);
});

it('uses local storage immediately when the live iframe has no trusted editor parent', () => {
  const postMessage = frame(`live--${projectId}.lovableproject.com`, vi.fn(), 'https://embed.example.test');
  localStorage.setItem(sessionKey, session);

  expect(brokeredPreviewStorage()?.getItem(sessionKey)).toBe(session);
  expect(postMessage).not.toHaveBeenCalled();
});

it('still allows an editor preview broker to answer the startup retry', async () => {
  vi.useFakeTimers();
  const postMessage = frame(`id-preview--${projectId}.lovableproject.com`);
  const storage = brokeredPreviewStorage()!;

  const read = storage.getItem(sessionKey);
  await vi.advanceTimersByTimeAsync(2250);
  const [{ requestId }] = postMessage.mock.calls[1];
  window.dispatchEvent(new MessageEvent('message', {
    origin: editor,
    data: { type: 'lovable-preview-auth:result', requestId, ok: true, value: session },
  }));

  await expect(read).resolves.toBe(session);
});
