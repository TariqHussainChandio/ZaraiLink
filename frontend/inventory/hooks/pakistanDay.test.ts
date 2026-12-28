import { act, renderHook } from '@testing-library/react-native';
import { usePakistanDay } from './pakistanDay';

// B5 verification: a report left open past midnight kept yesterday as its "to". D30: the day is the Pakistan day.

afterEach(() => jest.useRealTimers());

describe('usePakistanDay', () => {
  it('moves to the new day at Pakistan midnight, and again the night after', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-18T18:59:50Z') });
    const { result } = await renderHook(() => usePakistanDay());
    expect(result.current).toBe('2026-10-18');

    await act(async () => jest.advanceTimersByTime(9_000));
    expect(result.current).toBe('2026-10-18');

    await act(async () => jest.advanceTimersByTime(2_000));
    expect(result.current).toBe('2026-10-19');

    await act(async () => jest.advanceTimersByTime(24 * 60 * 60 * 1000));
    expect(result.current).toBe('2026-10-20');
  });

  it('is already the next day at 2 am, while UTC is still on the day before', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-31T21:00:00Z') });
    const { result } = await renderHook(() => usePakistanDay());
    expect(result.current).toBe('2026-11-01');
  });
});
