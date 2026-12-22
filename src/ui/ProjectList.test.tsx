// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { StoredProject } from '../core/oldProject';
import { serializeProject } from '../core/projectFile';
import { makeProject } from '../core/testing';
import type { ProjectStore } from '../platform/types';
import { ProjectList } from './ProjectList';

function memoryStore(...initial: StoredProject[]) {
  const all = new Map(initial.map((p) => [p.id, p]));
  const store: ProjectStore = {
    list: async () => [...all.values()].map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
    load: async (id) => all.get(id) ?? null,
    save: async (p) => void all.set(p.id, p),
    remove: async (id) => void all.delete(id),
  };
  return { store, all };
}
const upload = (text: string) =>
  userEvent.upload(screen.getByLabelText('匯入作品檔'), new File([text], 'a.json', { type: 'application/json' }));

let mem: ReturnType<typeof memoryStore>;
beforeEach(async () => {
  mem = memoryStore(makeProject());
  render(<ProjectList store={mem.store} onOpen={vi.fn()} onNew={vi.fn()} />);
  await screen.findByRole('button', { name: '開啟 貓咪毛衣' });
});
afterEach(cleanup);

test('reminds people to back up', () => {
  expect(screen.getByText(/請定期匯出備份/)).toBeInTheDocument();
});

test('asks before deleting', async () => {
  await userEvent.click(screen.getByRole('button', { name: '刪除 貓咪毛衣' }));
  expect(mem.all.size).toBe(1);
  await userEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(mem.all.size).toBe(1);
  await userEvent.click(screen.getByRole('button', { name: '刪除 貓咪毛衣' }));
  await userEvent.click(screen.getByRole('button', { name: '確定刪除' }));
  await waitFor(() => expect(mem.all.size).toBe(0));
});

describe('importing a project file', () => {
  test('adds a new project', async () => {
    await upload(serializeProject(makeProject({ id: 'p2', name: '圍巾' })));
    expect(await screen.findByRole('button', { name: '開啟 圍巾' })).toBeInTheDocument();
  });
  test('can replace a project with the same id', async () => {
    await upload(serializeProject(makeProject({ name: '新版' })));
    expect(mem.all.get('p1')!.name).toBe('貓咪毛衣');
    await userEvent.click(await screen.findByRole('button', { name: '覆蓋' }));
    await waitFor(() => expect(mem.all.get('p1')!.name).toBe('新版'));
    // A fresh stamp, so a tab still showing the old project notices
    expect(mem.all.get('p1')!.updatedAt).not.toBe(makeProject().updatedAt);
  });
  test('can keep both', async () => {
    await upload(serializeProject(makeProject({ name: '新版' })));
    await userEvent.click(await screen.findByRole('button', { name: '另存' }));
    await waitFor(() => expect(mem.all.size).toBe(2));
    expect(mem.all.get('p1')!.name).toBe('貓咪毛衣');
  });
  test('can be cancelled', async () => {
    await upload(serializeProject(makeProject({ name: '新版' })));
    await userEvent.click(await screen.findByRole('button', { name: '取消' }));
    expect(screen.queryByRole('button', { name: '覆蓋' })).toBeNull();
    expect([...mem.all.values()].map((p) => p.name)).toEqual(['貓咪毛衣']);
  });
  test.each([
    ['{', '這不是作品檔'],
    [JSON.stringify({ ...makeProject(), formatVersion: 3 }), '這個作品檔來自較新的版本'],
    [JSON.stringify({ formatVersion: 1 }), '作品檔內容不完整或已損壞'],
  ])('explains a bad file %#', async (text, message) => {
    await upload(text);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(mem.all.size).toBe(1);
  });
});
