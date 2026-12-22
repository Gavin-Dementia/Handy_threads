// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { resizeBlank, setBlankGauge } from '../core/blank';
import { buildChart, setCells } from '../core/chart';
import { makeBlankDesign, makeDesign, makeYarn } from '../core/testing';
import type { Design } from '../core/types';
import { PicturePanel } from './PicturePanel';
import { SettingsPanel } from './SettingsPanel';
import { YarnPanel } from './YarnPanel';

afterEach(cleanup);
const image = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };

function settings(design: Design = makeDesign()) {
  const onChange = vi.fn<(d: Design) => void>();
  render(<SettingsPanel design={design} onChange={onChange} />);
  return onChange;
}
function yarns(design: Design = makeDesign()) {
  const onChange = vi.fn<(d: Design) => void>();
  render(<YarnPanel design={design} grid={buildChart(design, image, 's').grid} onChange={onChange} />);
  return onChange;
}
function picture(design: Design = makeDesign()) {
  const onChange = vi.fn<(d: Design) => void>();
  render(<PicturePanel design={design} image={image} onChange={onChange} onReplaceImage={vi.fn()} />);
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
  test('protects the base size, and the last size', async () => {
    const onChange = settings();
    expect(size('S').getByRole('button', { name: '刪除尺寸 S' })).toBeDisabled();
    await userEvent.click(size('M').getByRole('button', { name: '刪除尺寸 M' }));
    expect(onChange.mock.calls[0][0].sizes.map((s) => s.id)).toEqual(['s', 'l']);
  });
  test('adds a size with its own id', async () => {
    const onChange = settings();
    await userEvent.click(screen.getByRole('button', { name: '新增尺寸' }));
    const ids = onChange.mock.calls[0][0].sizes.map((s) => s.id);
    expect(new Set(ids).size).toBe(4);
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
  test('switches between A and B', async () => {
    const onChange = picture();
    await userEvent.click(screen.getByLabelText(/B 大小不變/));
    expect(onChange.mock.calls[0][0].mode).toBe('fixed');
  });
  test('choosing another base size keeps every chart the same when scaling', async () => {
    const onChange = settings();
    await userEvent.click(size('L').getByLabelText('基準尺寸'));
    expect(onChange.mock.calls[0][0].motif).toEqual({ baseSizeId: 'l', widthCm: 36, topCm: 12, offsetXCm: 0 });
  });
});

describe('SettingsPanel of a blank chart', () => {
  test('is about stitches and rows, not centimetres or a picture', () => {
    settings(makeBlankDesign());
    expect(size('S').getByLabelText('針數')).toHaveValue('40');
    expect(size('S').getByLabelText('行數')).toHaveValue('40');
    expect(size('S').getByText('約 20 × 14.3 cm')).toBeInTheDocument();
    for (const label of ['寬', '高', '基準尺寸']) expect(size('S').queryByLabelText(label)).toBeNull();
    expect(screen.queryByRole('heading', { name: '圖案' })).toBeNull();
    expect(screen.queryByRole('button', { name: '更換圖片' })).toBeNull();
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
    expect(onChange).toHaveBeenLastCalledWith(setBlankGauge(design, { stitchesPer10cm: 17, rowsPer10cm: 28 }));
  });
  test('any size but the last can be deleted', async () => {
    const one = makeBlankDesign();
    const onChange = settings({ ...one, sizes: [one.sizes[0], { ...one.sizes[0], id: 'm', name: 'M' }] });
    await userEvent.click(size('S').getByRole('button', { name: '刪除尺寸 S' }));
    const next = onChange.mock.calls[0][0];
    expect(next.sizes.map((s) => s.id)).toEqual(['m']);
    expect(next.motif.baseSizeId).toBe('m');
    cleanup();
    settings(one);
    expect(size('S').getByRole('button', { name: '刪除尺寸 S' })).toBeDisabled();
  });
});

describe('YarnPanel', () => {
  test('offers nothing about picture colours for a blank chart', () => {
    yarns(makeBlankDesign());
    expect(screen.getByRole('button', { name: '新增線' })).toBeInTheDocument();
    for (const name of ['依線色重新對色', '重新自動選色']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(document.body.textContent).not.toContain('對色');
  });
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
  test('matching again uses the real yarn colours', async () => {
    const d = makeDesign();
    d.yarns[1] = { ...d.yarns[1], color: [1, 2, 3] };
    const onChange = picture(d);
    await userEvent.click(screen.getByRole('button', { name: '依線色重新對色' }));
    expect(onChange.mock.calls[0][0].yarns[1].matchColor).toEqual([1, 2, 3]);
  });
  test('picks a new palette from the picture', async () => {
    const onChange = picture(setCells(makeDesign(), 's', [{ col: 0, row: 0 }], 1));
    await userEvent.click(screen.getByRole('button', { name: '重新自動選色' }));
    const next = onChange.mock.calls[0][0];
    expect(next.yarns.map((y) => y.color)).toEqual([[255, 255, 255]]);
    expect(next.backgroundIndex).toBe(0);
  });
  test('a new yarn waits outside the picture matching', async () => {
    const onChange = yarns();
    await userEvent.click(screen.getByRole('button', { name: '新增線' }));
    expect(onChange.mock.calls[0][0].yarns[2].matchColor).toBeNull();
  });
  test('adds up to 12 yarns', () => {
    yarns(makeDesign({ yarns: Array.from({ length: 12 }, (_, i) => makeYarn(`y${i}`, [i, i, i])) }));
    expect(screen.getByRole('button', { name: '新增線' })).toBeDisabled();
  });
});
