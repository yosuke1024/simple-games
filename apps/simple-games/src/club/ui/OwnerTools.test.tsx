import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema, type ClubConnection } from '@/storage/schemas';
import { preferencesKVWithReadStatus } from '@/storage/kv';
import { addClubConnection, loadClubConnections } from '../storage/connections';
import { ClubManagementScreen } from './ClubManagementScreen';
import { ClubSettingsFields, INITIAL_CLUB_SETTINGS } from './ClubSettingsFields';
import { AlbumsScreen } from './AlbumsScreen';
import { RecordBookScreen, type RecordBookView } from './RecordBookScreen';

const ORIGIN = 'https://managed.example.com';
const ENDPOINT = `${ORIGIN}/clubs/c_one`;
const DATE = '2026-10-23T00:00:00.000Z';
const CLUB = { id: 'c_one', name: 'Family', createdAt: DATE };
const MEMBER = { id: 'm_one', nickname: 'Ken', role: 'owner' as const, joinedAt: DATE };
const CONNECTION: ClubConnection = {
  endpoint: ENDPOINT,
  clubId: CLUB.id,
  clubName: CLUB.name,
  memberId: MEMBER.id,
  memberToken: 'member-token-secret',
  nickname: MEMBER.nickname,
  role: 'owner',
  joinedAt: DATE,
};
const ENTRY = {
  id: 'r_one',
  memberId: MEMBER.id,
  nickname: MEMBER.nickname,
  submittedAt: DATE,
  facts: { elapsedSeconds: 100, mistakes: 0, hints: 0 },
  seed: 's',
  boardDigest: 'sd1:a',
};
const RECORDS = {
  club: { id: CLUB.id, name: CLUB.name },
  generatedAt: DATE,
  memberCount: 3,
  basis: 'retained-member-bests',
  tables: [
    {
      gameId: 'sudoku',
      paramsKey: 'hard',
      participantCount: 2,
      axis: { fact: 'elapsedSeconds', direction: 'asc' },
      leader: ENTRY,
      medianBestValue: 150,
      me: { rank: 1, entry: ENTRY },
    },
  ],
  nextAfter: null,
  daily: [],
  nextDailyAfter: null,
};
const ALBUM = {
  id: 'a_one',
  title: 'October bests',
  createdAt: DATE,
  itemCount: 1,
  tables: [{ gameId: 'sudoku', paramsKey: 'hard', entry: ENTRY }],
  daily: [],
  unavailableCount: 0,
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const renderPanel = (node: ReactNode, language: 'en' | 'ja' = 'en') =>
  render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
      {node}
    </SettingsProvider>,
  );
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('owner Club tools', () => {
  it('filters only loaded game or mode titles, keeping both the results and the cursor on return', async () => {
    const tables = ['easy', 'normal', 'hard', 'first', 'second', 'third', 'fourth'].map(
      (paramsKey) => ({ ...RECORDS.tables[0], paramsKey }),
    );
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes('after=second'))
        return reply({
          ...RECORDS,
          tables: [...tables.slice(-1), { ...tables[0], gameId: 'minesweeper' }],
        });
      return reply({ ...RECORDS, tables, nextAfter: 'second' });
    });
    vi.stubGlobal('fetch', fetcher);
    const user = userEvent.setup();
    const albums = vi.fn();
    const view = (saved?: RecordBookView) => (
      <RecordBookScreen view={saved} connection={CONNECTION} onBack={vi.fn()} onAlbums={albums} />
    );
    const page = renderPanel(view());
    await screen.findByRole('table', { name: 'Sudoku · Hard' });
    expect(screen.getAllByRole('table')).toHaveLength(7);
    const query = screen.getByRole('searchbox');
    fireEvent.change(query, { target: { value: 'Ken' } });
    expect(screen.queryByRole('table')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.change(query, { target: { value: 'ＭＩＮＥ' } });
    await user.click(screen.getByRole('button', { name: 'More records' }));
    await screen.findByRole('table', { name: /Minesweeper/ });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'More records' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Record albums' }));
    page.unmount();
    expect(albums).toHaveBeenCalledTimes(1);
    renderPanel(view(albums.mock.calls[0]![1]));
    expect(screen.getByRole('searchbox')).toHaveValue('ＭＩＮＥ');
    expect(screen.getByRole('table', { name: /Minesweeper/ })).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox'));
    expect(screen.getAllByRole('table')).toHaveLength(8);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('keeps the data and the failure with the pressed More records action and allows a retry', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply({ ...RECORDS, nextAfter: 'next' }))
      .mockRejectedValueOnce(Error('offline'))
      .mockResolvedValueOnce(reply({ ...RECORDS, nextAfter: 'next' }));
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<RecordBookScreen connection={CONNECTION} onAlbums={vi.fn()} onBack={vi.fn()} />);
    const user = userEvent.setup();
    const more = await screen.findByRole('button', { name: 'More records' });
    await user.click(more);
    expect(more.closest('section')).toContainElement(await screen.findByRole('alert'));
    expect(screen.getAllByRole('table')).toHaveLength(1);
    await user.click(more);
    await waitFor(() => expect(more).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  const createDraft = async () => {
    const user = userEvent.setup();
    const open = await screen.findByRole('button', { name: 'Create album' });
    await waitFor(() => expect(open).not.toBeDisabled());
    await user.click(open);
    const title = await screen.findByRole('textbox', { name: 'Album title' });
    return { title, user };
  };
  const back = () => screen.getByRole('button', { name: 'Back' });

  it('distinguishes drafting from publishing and preserves a selection when querying or cancelling Back', async () => {
    const tables = ['easy', 'medium', 'hard', 'one', 'two', 'three', 'four'].map((paramsKey) => ({
      ...RECORDS.tables[0],
      paramsKey,
    }));
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith('/albums') ? reply({ albums: [] }) : reply({ ...RECORDS, tables }),
    );
    vi.stubGlobal('fetch', fetcher);
    const exit = vi.fn();
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={exit} />);
    const { title, user } = await createDraft();
    await user.type(title, ALBUM.title);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes[0]).toHaveAccessibleDescription(/Ken/);
    await user.click(boxes[0]!);
    const search = screen.getByRole('searchbox');
    await user.type(search, 'Hard{Enter}');
    const hard = screen.getByRole('checkbox');
    expect(hard).toHaveFocus();
    await user.click(hard);
    await screen.findByText('2 of 50 selected');
    await user.click(screen.getByRole('button', { name: 'Selected only' }));
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    await user.click(back());
    await user.keyboard('{Escape}');
    expect(title).toHaveValue(ALBUM.title);
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    await user.click(back());
    await user.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(exit).not.toHaveBeenCalled();
    expect((await createDraft()).title).toHaveValue('');
    expect(screen.queryByRole('checkbox', { checked: true })).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('does not resurrect a discarded draft when another page arrives', async () => {
    let finish!: (response: Response) => void;
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply({ albums: [] }))
      .mockResolvedValueOnce(reply({ ...RECORDS, nextAfter: 'later' }))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={vi.fn()} />);
    const { user } = await createDraft();
    await user.click(screen.getByRole('button', { name: 'More records' }));
    await user.click(back());
    await act(async () => finish(reply(RECORDS)));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Create album' })).toBeEnabled();
  });

  it('shows publication failures where they can be retried, with a single operation id', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply({ albums: [] }))
      .mockResolvedValueOnce(reply(RECORDS))
      .mockRejectedValueOnce(Error('reply lost'))
      .mockResolvedValueOnce(reply(ALBUM, 200))
      .mockResolvedValueOnce(new Response(null, { status: 204, headers: { 'X-Club-Api': '1' } }));
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={vi.fn()} />);
    const { title, user } = await createDraft();
    await user.click(screen.getByRole('checkbox'));
    await user.type(title, ALBUM.title + '{Enter}');
    expect(fetcher).toHaveBeenCalledTimes(2);
    const publish = screen.getByRole('button', { name: 'Publish album' });
    await user.click(publish);
    expect(publish.parentElement).toContainElement(await screen.findByRole('alert'));
    await user.click(publish);
    await screen.findByRole('heading', { name: ALBUM.title });
    expect(fetcher.mock.calls[2]![1].body).toEqual(fetcher.mock.calls[3]![1].body);
    expect(fetcher).toHaveBeenCalledTimes(4);
    await user.click(screen.getByRole('button', { name: 'Delete album' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(ALBUM.title);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByRole('button', { name: 'Create album' });
    expect(screen.queryByText(ALBUM.title)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it('explains the club limit without retrieving any owner records', async () => {
    const albums = Array.from({ length: 24 }, (_, i) => ({ ...ALBUM, id: 'a_' + i }));
    const fetcher = vi.fn().mockResolvedValueOnce(reply({ albums }));
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={vi.fn()} />);
    expect(await screen.findByText('All 24 album slots are in use.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create album' })).not.toBeEnabled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('independently exhausts the two cursors and submits only the chosen table and daily references', async () => {
    const daily = (challengeId: string) => ({
      challengeId,
      gameId: 'sudoku',
      params: { difficulty: 'hard' },
      daily: '2026-10-23',
      contractVersion: 1,
      seed: 'do-not-publish',
      boardDigest: 'sd1:test',
      participantCount: 1,
      axis: null,
      leader: { ...ENTRY, outcome: 'completed' },
      me: null,
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply({ albums: [] }))
      .mockResolvedValueOnce(reply({ ...RECORDS, daily: [daily('one')], nextDailyAfter: 'd2' }))
      .mockResolvedValueOnce(
        reply({
          ...RECORDS,
          tables: [{ ...RECORDS.tables[0], gameId: 'unexpected' }],
          nextAfter: 't2',
          daily: [daily('one'), daily('two'), daily('two')],
        }),
      )
      .mockResolvedValueOnce(reply(ALBUM, 201));
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={vi.fn()} />);
    const { user, title } = await createDraft();
    await user.type(title, ALBUM.title);
    const [first, second] = screen.getAllByRole('checkbox');
    await user.click(first!);
    await user.click(second!);
    await user.click(screen.getByRole('button', { name: 'More records' }));
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(3));
    expect(screen.queryByRole('button', { name: 'More records' })).toBeNull();
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    expect(fetcher.mock.calls[2]![0]).toContain('dailyAfter=d2');
    await user.click(screen.getByRole('button', { name: 'Publish album' }));
    await screen.findByRole('heading', { name: ALBUM.title });
    expect(JSON.parse(fetcher.mock.calls[3]![1].body)).toEqual({
      tables: [{ gameId: 'sudoku', paramsKey: 'hard' }],
      challengeIds: ['one'],
      title: ALBUM.title,
      clientId: expect.any(String),
    });
  });

  function settingsForm(fetcher: (url: string, options: RequestInit) => Promise<Response>) {
    vi.stubGlobal('fetch', fetcher);
    const changed = vi.fn();
    const back = vi.fn();
    renderPanel(<ClubManagementScreen connection={CONNECTION} onChanged={changed} onBack={back} />);
    return { changed, back, user: userEvent.setup() };
  }

  const initial = {
    visibility: 'private',
    approvalRequired: true,
    allowedGameIds: ['sudoku', 'future-game'],
  };

  it('keeps a failed decision with its applicant and still has the other requests', async () => {
    const requests = ['Yu', 'Noa', 'Ken'].map((nickname, i) => ({
      id: 'jr_' + i,
      nickname,
      createdAt: DATE,
      expiresAt: '2026-10-30T00:00:00.000Z',
      status: 'pending',
    }));
    const { user } = settingsForm(async (url) => {
      if (url.endsWith('/approve')) throw new Error('offline');
      return reply(url.endsWith('/settings') ? initial : requests);
    });
    const button = (await screen.findAllByRole('button', { name: 'Approve' }))[1]!;
    await user.click(button);
    expect(button.closest('section')).toContainElement(await screen.findByRole('alert'));
    expect(button).toHaveAccessibleDescription('Noa');
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(3);
  });

  it('does not repeat accepted settings or a rename after a failed local write', async () => {
    await addClubConnection(CONNECTION);
    const patch: string[] = [];
    const { user } = settingsForm(async (url, options) => {
      if (options.method === 'GET') return reply(url.endsWith('/settings') ? initial : []);
      patch.push(url);
      if (url.endsWith('/settings')) return reply({ ...initial, allowedGameIds: null });
      return reply({ ...CLUB, name: 'Family 2' });
    });
    await user.type(await screen.findByRole('textbox', { name: 'Club name' }), ' 2');
    await user.click(screen.getByRole('radio', { name: 'All supported games' }));
    const save = screen.getByRole('button', { name: 'Save' });
    const write = vi.spyOn(preferencesKVWithReadStatus, 'set').mockResolvedValueOnce(undefined);
    await user.click(save);
    await screen.findByRole('alert');
    expect(patch).toHaveLength(1);
    const normal = write.getMockImplementation()!;
    write.mockImplementationOnce(normal).mockResolvedValueOnce(undefined);
    await user.click(save);
    await screen.findByRole('alert');
    write.mockRestore();
    expect(save).toBeEnabled();
    await user.click(save);
    await screen.findByText('Settings saved');
    expect(patch).toHaveLength(2);
    expect((await loadClubConnections())[0]?.clubName).toBe('Family 2');
  });

  it('keeps edits while refreshing requests, confirms only an unsaved exit and sends only changed settings', async () => {
    await addClubConnection(CONNECTION);
    const reads: string[] = [];
    const changes: unknown[] = [];
    const { back, user } = settingsForm(async (url, options) => {
      if (options.method === 'PATCH') {
        const patch = JSON.parse(String(options.body));
        changes.push(patch);
        return reply({ ...initial, ...patch });
      }
      reads.push(url);
      return reply(url.endsWith('/settings') ? initial : []);
    });
    const save = await screen.findByRole('button', { name: 'Save' });
    const leave = screen.getByRole('button', { name: 'Back' });
    expect(save).toBeDisabled();
    const visible = screen.getByRole('radio', { name: 'Public' });
    await user.click(visible);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(save).toBeEnabled());
    expect(visible).toBeChecked();
    expect(reads.filter((url) => url.endsWith('/settings'))).toHaveLength(1);
    expect(reads.filter((url) => url.endsWith('/join-requests'))).toHaveLength(2);
    await user.click(leave);
    expect(screen.getByRole('alertdialog').closest('[inert]')).toBeNull();
    expect(leave.closest('header')).toHaveAttribute('inert');
    expect(save.closest('.club-body')).toHaveAttribute('inert');
    expect(back).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(leave).toHaveFocus();
    expect(leave.closest('[inert]')).toBeNull();
    expect(save.closest('[inert]')).toBeNull();
    expect(changes).toHaveLength(0);
    await user.click(save);
    await screen.findByText('Settings saved');
    expect(changes).toEqual([{ visibility: 'public' }]);
    expect(save).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Private' }));
    expect(screen.queryByText('Settings saved')).toBeNull();
    await user.click(leave);
    await user.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(back).toHaveBeenCalledOnce();
    expect(changes).toHaveLength(1);
  });

  it('matches Japanese headings only inside the supported games and preserves hidden picks', () => {
    const onChange = vi.fn();
    const settings = { ...INITIAL_CLUB_SETTINGS, allowedGameIds: ['minesweeper', 'future-game'] };
    renderPanel(<ClubSettingsFields settings={settings} onChange={onChange} />, 'ja');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'ババ抜き' } });
    expect(screen.queryByRole('checkbox', { name: 'Old Maid' })).toBeNull();
    fireEvent.change(search, { target: { value: 'ナンプレ' } });
    expect(screen.getByRole('checkbox', { name: 'Sudoku' })).not.toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: '該当分をすべて選択' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      ...settings,
      allowedGameIds: ['minesweeper', 'future-game', 'sudoku'],
    });
  });

  it('narrows game choices locally, preserves selections outside the filter and does not submit on Enter', async () => {
    await addClubConnection(CONNECTION);
    const changes: unknown[] = [];
    const { user } = settingsForm(async (url, options) => {
      if (options.method === 'PATCH') {
        const patch = JSON.parse(String(options.body));
        changes.push(patch);
        return reply({ ...initial, ...patch });
      }
      return reply(url.endsWith('/settings') ? initial : []);
    });
    const search = await screen.findByRole('searchbox');
    await user.type(search, 'Ｍｉｎｅｓｗｅｅｐｅｒ{Enter}');
    expect(screen.queryByRole('checkbox', { name: 'Sudoku' })).toBeNull();
    const one = screen.getByRole('checkbox', { name: 'Minesweeper' });
    expect(one).toHaveFocus();
    expect(changes).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: 'Select all matching games' }));
    expect(one).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'All supported games' }));
    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Selected games' }));
    expect(screen.getByRole('checkbox', { name: 'Sudoku' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Minesweeper' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Settings saved');
    expect(changes).toEqual([{ allowedGameIds: ['sudoku', 'future-game', 'minesweeper'] }]);
  });

  it('allows editing when requests are unavailable, never calls an error an empty list', async () => {
    let requests = 0;
    const { user } = settingsForm(async (url) => {
      if (url.endsWith('/settings')) return reply(initial);
      if (++requests === 1) throw new Error('offline');
      return reply([]);
    });
    await screen.findByRole('alert');
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Public' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText('Nothing here yet.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('retries a failed rename without repeating settings the server already accepted', async () => {
    await addClubConnection(CONNECTION);
    const patched: string[] = [];
    let attempts = 0;
    const { user } = settingsForm(async (url, options) => {
      if (options.method === 'GET') return reply(url.endsWith('/settings') ? initial : []);
      if (url.endsWith('/settings')) {
        patched.push(url);
        return reply({ ...initial, visibility: 'public' });
      }
      if (++attempts === 1) throw new Error('offline');
      return reply({ ...CLUB, name: 'Family 2' });
    });
    await user.type(await screen.findByRole('textbox', { name: 'Club name' }), ' 2');
    await user.click(screen.getByRole('radio', { name: 'Public' }));
    const save = screen.getByRole('button', { name: 'Save' });
    await user.click(save);
    await screen.findByRole('alert');
    expect(screen.queryByText('Settings saved')).toBeNull();
    expect(save).toBeEnabled();
    await user.click(save);
    await screen.findByText('Settings saved');
    expect(patched).toHaveLength(1);
    expect(attempts).toBe(2);
    expect(save).toBeDisabled();
  });

  it('saves independent visibility, approval and game choices and approves a pending member explicitly', async () => {
    await addClubConnection(CONNECTION);
    const request = {
      id: 'jr_one',
      nickname: 'Mika',
      createdAt: DATE,
      expiresAt: '2026-10-30T00:00:00.000Z',
      status: 'pending',
    };
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.endsWith('/settings') && options.method === 'GET')
        return reply({
          visibility: 'private',
          approvalRequired: false,
          allowedGameIds: ['sudoku'],
        });
      if (url.endsWith('/settings') && options.method === 'PATCH')
        return reply(JSON.parse(String(options.body)));
      if (url.endsWith('/join-requests')) return reply([request]);
      if (url.endsWith('/join-requests/jr_one/approve'))
        return reply({ status: 'approved', request: { ...request, status: 'approved' } });
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const changed = vi.fn();
    renderPanel(
      <ClubManagementScreen connection={CONNECTION} onChanged={changed} onBack={vi.fn()} />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Public' }));
    await user.click(screen.getByRole('checkbox', { name: 'Approve new members automatically' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sudoku' }));
    await user.click(screen.getByRole('checkbox', { name: 'Minesweeper' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Settings saved');
    const patch = fetcher.mock.calls.find(([, options]) => options.method === 'PATCH');
    expect(JSON.parse(patch![1].body)).toEqual({
      visibility: 'public',
      approvalRequired: true,
      allowedGameIds: ['minesweeper'],
    });
    expect((await loadClubConnections())[0]?.allowedGameIds).toEqual(['minesweeper']);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/approve'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.queryByText('Mika')).toBeNull());
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes('/approve'))).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('publishes only selected record references after the member-visibility disclosure', async () => {
    let published = false;
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.includes('/owner/records?')) return reply(RECORDS);
      if (url.endsWith('/albums') && options.method === 'GET')
        return reply({ albums: published ? [ALBUM] : [] });
      if (url.endsWith('/albums') && options.method === 'POST') {
        published = true;
        return reply(ALBUM, 201);
      }
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={CONNECTION} onBack={vi.fn()} />);
    const user = userEvent.setup();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Create album' })).not.toBeDisabled(),
    );
    expect(screen.getByText(/Members of this Club can read the album/)).toBeInTheDocument();
    expect(fetcher.mock.calls.some(([, options]) => options.method === 'POST')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Create album' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Album title' }), {
      target: { value: ALBUM.title },
    });
    await user.click(screen.getByRole('checkbox', { name: /Sudoku.*Hard/ }));
    await user.click(screen.getByRole('button', { name: 'Publish album' }));
    await screen.findByRole('heading', { name: ALBUM.title });
    const publish = fetcher.mock.calls.find(([, options]) => options.method === 'POST');
    expect(JSON.parse(publish![1].body)).toEqual({
      title: ALBUM.title,
      tables: [{ gameId: 'sudoku', paramsKey: 'hard' }],
      challengeIds: [],
      clientId: expect.stringMatching(/^[a-f0-9]{32}$/),
    });
    expect(publish![1].body).not.toContain('elapsedSeconds');
  });

  it('lets a member read an album with missing sources without offering owner actions', async () => {
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/albums')) return reply({ albums: [ALBUM] });
      if (url.endsWith('/albums/a_one'))
        return reply({ ...ALBUM, tables: [], unavailableCount: 1 });
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderPanel(<AlbumsScreen connection={{ ...CONNECTION, role: 'member' }} onBack={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /October bests/ }));
    await screen.findByText('1 records are no longer available.');
    expect(screen.queryByRole('button', { name: 'Publish album' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create album' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete album' })).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/owner/records'))).toBe(false);
  });

  it.each([false, true])(
    'reads available owned Clubs without adding memberships or consent, even when one connection fails: %s',
    async (oneFails) => {
      const clubs = ['c_one', 'c_two'].map((id) => ({
        id,
        name: id,
        endpoint: `${ORIGIN}/clubs/${id}`,
        createdAt: DATE,
        memberCount: 3,
        visibility: 'private' as const,
        approvalRequired: false,
        allowedGameIds: null,
        status: 'ready' as const,
      }));
      const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
        if (url.endsWith('/connect')) {
          const club = clubs.find((c) => url.includes(`/clubs/${c.id}/`))!;
          expect(options.headers).toMatchObject({ Authorization: 'Bearer owner-secret' });
          if (oneFails && club.id === 'c_two')
            return reply(
              { error: { code: 'internal_error', message: 'temporarily unavailable' } },
              500,
            );
          return reply({
            club: { id: club.id, name: club.name, createdAt: DATE },
            member: MEMBER,
            memberToken: `token-${club.id}`,
            endpoint: club.endpoint,
          });
        }
        if (url.includes('/owner/records?')) {
          const club = clubs.find((c) => url.startsWith(c.endpoint))!;
          expect(options.headers).toMatchObject({ Authorization: `Bearer token-${club.id}` });
          return reply({ ...RECORDS, club: { id: club.id, name: club.name } });
        }
        return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
      });
      vi.stubGlobal('fetch', fetcher);
      renderPanel(
        <RecordBookScreen
          managed={{
            origin: ORIGIN,
            token: 'owner-secret',
            owner: {
              owner: {
                id: 'o_one',
                plan: 'basic',
                validUntil: '2026-11-23T00:00:00.000Z',
                status: 'active',
              },
              limits: { maxClubs: 3, maxMembersPerClub: 50 },
              clubs,
              benefits: {
                adRemoval: {
                  requiredMembers: 50,
                  memberCount: clubs.reduce((sum, club) => sum + club.memberCount, 0),
                  active: false,
                  validUntil: '2026-11-23T00:00:00.000Z',
                },
              },
            },
          }}
          onAlbums={vi.fn()}
          onBack={vi.fn()}
        />,
      );
      await screen.findAllByText(oneFails ? 'c_one' : 'c_two');
      expect(await loadClubConnections()).toEqual([]);
      expect(
        fetcher.mock.calls.filter(([url]) => String(url).includes('/owner/records?')),
      ).toHaveLength(oneFails ? 1 : 2);
      expect(screen.getAllByText('2 members with records')).toHaveLength(oneFails ? 1 : 2);
      expect(screen.getAllByText('Your place among members: #1')).toHaveLength(oneFails ? 1 : 2);
      if (oneFails) expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.');
    },
  );
});
