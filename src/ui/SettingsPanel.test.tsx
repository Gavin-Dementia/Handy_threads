// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildChart } from '../core/chart';
import { changeGauge, resizeBlank } from '../core/resize';
import { makeBlankDesign, makeDesign, makeYarn } from '../core/testing';
import type { Design } from '../core/types';
import { SettingsPanel } from './SettingsPanel';
import { YarnPanel } from './YarnPanel';

afterEach(cleanup);

function settings(design: Design = makeDesign()) {
  const onChange = vi.fn<(d: Design) => void>();
  render(<SettingsPanel design={design} onChange={onChange} />);
  return onChange;
}
function yarns(design: Design = makeDesign()) {
  const onChange = vi.fn<(d: Design) => void>();
  render(<YarnPanel design={design} grid={buildChart(design, 's').grid} onChange={onChange} onMerge={vi.fn()} />);
  return onChange;
}
const size = (name: string) => within(screen.getByRole('group', { name: `尺寸 ${name}` }));
const retype = async (input: HTMLElement, text: string) => {
  await userEvent.clear(input);
  await userEvent.type(input, `${text}{Enter}`);
};

describe('SettingsPanel', () => {
  test('shows stitches and the real size', () => {
    settings();
    expect(size('S').getByText('80 針 × 112 行（實際 40 × 40 cm）')).toBeInTheDocument();
  });
  test('changes a size', async () => {
    const onChange = settings();
    await retype(size('M').getByLabelText('寬'), '52');
    expect(onChange.mock.calls[0][0].sizes[1].widthCm).toBe(52);
  });
  test('refuses a chart that is too large', async () => {
    const onChange = settings();
    await retype(size('M').getByLabelText('寬'), '400');
    expect(screen.getByRole('alert')).toHaveTextContent('超過 500 × 800 格，請調整尺寸或密度');
    expect(onChange).not.toHaveBeenCalled();
  });
  test('deletes a size with everything on it, but not the last one', async () => {
    const onChange = settings();
    await userEvent.click(size('S').getByRole('button', { name: '刪除尺寸 S' }));
    const next = onChange.mock.calls[0][0];
    expect(next.sizes.map((s) => s.id)).toEqual(['m', 'l']);
    expect(Object.keys(next.placements)).toEqual(['m', 'l']);
    expect(next.blocks).toHaveLength(1);
  });
  test('adds a size with its own id', async () => {
    const onChange = settings();
    await userEvent.click(screen.getByRole('button', { name: '新增尺寸' }));
    const ids = onChange.mock.calls[0][0].sizes.map((s) => s.id);
    expect(new Set(ids).size).toBe(4);
    // It starts as a copy of the last size, blocks included
    const { placements } = onChange.mock.calls[0][0];
    expect(placements[ids[3]]).toEqual([{ ...placements.l[0], id: expect.not.stringMatching(/^p-l$/) }]);
  });
  test('names added sizes by a free number, because the screen already says 尺寸', async () => {
    const name = async (names: string[]) => {
      const design = makeDesign();
      const onChange = settings({ ...design, sizes: names.map((n, i) => ({ ...design.sizes[0], id: i ? n : 's', name: n })) });
      await userEvent.click(screen.getByRole('button', { name: '新增尺寸' }));
      cleanup();
      return onChange.mock.calls[0][0].sizes.at(-1)!.name;
    };
    expect(await name(['1'])).toBe('2');
    expect(await name(['S', 'M', 'L'])).toBe('4');
    expect(await name(['2', '3'])).toBe('4');
  });
});

describe('SettingsPanel of a blank chart', () => {
  test('is about stitches and rows, not centimetres or a picture', () => {
    settings(makeBlankDesign());
    expect(size('S').getByLabelText('針數')).toHaveValue('40');
    expect(size('S').getByLabelText('行數')).toHaveValue('40');
    expect(size('S').getByText('約 20 × 14.3 cm')).toBeInTheDocument();
    for (const label of ['寬', '高']) expect(size('S').queryByLabelText(label)).toBeNull();
  });
  test('changes stitches and rows', async () => {
    const design = makeBlankDesign();
    const onChange = settings(design);
    await retype(size('S').getByLabelText('針數'), '60');
    expect(onChange).toHaveBeenLastCalledWith(resizeBlank(design, 's', 60, 40));
    await retype(size('S').getByLabelText('行數'), '50');
    expect(onChange).toHaveBeenLastCalledWith(resizeBlank(design, 's', 40, 50));
  });
  test.each(['501', '3.5'])('refuses %s stitches', async (text) => {
    const onChange = settings(makeBlankDesign());
    await retype(size('S').getByLabelText('針數'), text);
    expect(screen.getByRole('alert')).toHaveTextContent('請輸入 1 到 500 的整數');
    expect(onChange).not.toHaveBeenCalled();
  });
  test('a new gauge keeps the stitch counts', async () => {
    const design = makeBlankDesign();
    const onChange = settings(design);
    await retype(screen.getByLabelText('10 cm 針數'), '17');
    expect(onChange).toHaveBeenLastCalledWith(changeGauge(design, { stitchesPer10cm: 17, rowsPer10cm: 28 }));
  });
  test('any size but the last can be deleted', async () => {
    const one = makeBlankDesign();
    const onChange = settings({ ...one, sizes: [one.sizes[0], { ...one.sizes[0], id: 'm', name: 'M' }] });
    await userEvent.click(size('S').getByRole('button', { name: '刪除尺寸 S' }));
    const next = onChange.mock.calls[0][0];
    expect(next.sizes.map((s) => s.id)).toEqual(['m']);
    cleanup();
    settings(one);
    expect(size('S').getByRole('button', { name: '刪除尺寸 S' })).toBeDisabled();
  });
});

describe('YarnPanel', () => {
  test('labels estimates without a swatch as rough', () => {
    yarns();
    expect(screen.getAllByText(/粗估/).length).toBeGreaterThan(0);
  });
  test('does not call a measured estimate rough', () => {
    yarns(makeDesign({ stitchLengthCm: 1.6 }));
    expect(screen.queryByText(/（粗估）/)).toBeNull();
  });
  test('warns when there is not enough yarn', () => {
    const d = makeDesign();
    d.yarns[0] = { ...d.yarns[0], ballLengthM: 1, ballsOwned: 1 };
    yarns(d);
    expect(screen.getByText(/不足/)).toBeInTheDocument();
  });
  test('the background yarn cannot be deleted, others can', async () => {
    const onChange = yarns();
    expect(screen.getByRole('button', { name: '刪除 灰' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '刪除 白' }));
    expect(onChange.mock.calls[0][0].yarns).toHaveLength(1);
  });
  test('a new yarn gets a name and a symbol of its own', async () => {
    const onChange = yarns();
    await userEvent.click(screen.getByRole('button', { name: '新增線' }));
    expect(onChange.mock.calls[0][0].yarns[2]).toMatchObject({ name: '線 A', symbol: '●' });
  });
  test('adds up to 24 yarns', () => {
    yarns(makeDesign({ yarns: Array.from({ length: 24 }, (_, i) => makeYarn(`y${i}`, [i, i, i])) }));
    expect(screen.getByRole('button', { name: '新增線' })).toBeDisabled();
  });
});
