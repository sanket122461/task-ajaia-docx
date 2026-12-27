import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { api } from '../api/client';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      listUsers: vi.fn(),
      listDocuments: vi.fn(),
      getDocument: vi.fn(),
    },
  };
});

describe('DocFlow Web App', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    vi.mocked(api.listUsers).mockResolvedValue({
      users: [
        {
          id: 'user-alice',
          name: 'Alice Chen',
          email: 'alice@docflow.dev',
          avatarColor: '#2563eb',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    vi.mocked(api.listDocuments).mockResolvedValue({
      ownedCount: 1,
      sharedCount: 1,
      documents: [
        {
          id: 'doc-1',
          title: 'Owned Roadmap',
          snippet: 'Owned content',
          ownerId: 'user-alice',
          ownerName: 'Alice Chen',
          ownerEmail: 'alice@docflow.dev',
          ownerAvatarColor: '#2563eb',
          accessRole: 'owner',
          shareCount: 1,
          attachmentCount: 0,
          sourceFilename: null,
          sourceType: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'doc-2',
          title: 'Shared Architecture',
          snippet: 'Shared content',
          ownerId: 'user-bob',
          ownerName: 'Bob Patel',
          ownerEmail: 'bob@docflow.dev',
          ownerAvatarColor: '#059669',
          accessRole: 'view',
          shareCount: 1,
          attachmentCount: 0,
          sourceFilename: null,
          sourceType: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    vi.mocked(api.getDocument).mockResolvedValue({
      document: {
        id: 'doc-1',
        title: 'Owned Roadmap',
        snippet: 'Owned content',
        contentHtml: '<h1>Roadmap</h1><p><strong>Goal</strong></p>',
        contentText: 'Roadmap Goal',
        ownerId: 'user-alice',
        ownerName: 'Alice Chen',
        ownerEmail: 'alice@docflow.dev',
        ownerAvatarColor: '#2563eb',
        accessRole: 'owner',
        shareCount: 1,
        attachmentCount: 0,
        sourceFilename: null,
        sourceType: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        shares: [],
        attachments: [],
      },
    });
  });

  it('distinguishes Owned by Me and Shared with Me documents and renders rich-text toolbar', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Owned by Me')).toBeInTheDocument();
      expect(screen.getByText('Shared with Me')).toBeInTheDocument();
    });

    expect(screen.getByText('Owned Roadmap')).toBeInTheDocument();
    expect(screen.getByText('Shared Architecture')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('View Only')).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: /rich text formatting/i })).toBeInTheDocument();
  });
});
