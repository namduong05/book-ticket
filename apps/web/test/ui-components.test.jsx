import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CitySelect } from '../src/components/CitySelect.jsx';
import { SearchBox } from '../src/components/SearchBox.jsx';
import { Modal, RatingStars } from '../src/components/ui/index.js';
import { CityProvider } from '../src/lib/city.jsx';

describe('Cinema UI components (C05)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('RatingStars supports mouse click and keyboard arrow navigation', () => {
    const onChange = vi.fn();
    render(<RatingStars value={3} onChange={onChange} />);

    const fourStars = screen.getByRole('radio', { name: '4 sao' });
    fireEvent.click(fourStars);
    expect(onChange).toHaveBeenCalledWith(4);

    const threeStars = screen.getByRole('radio', { name: '3 sao' });
    fireEvent.keyDown(threeStars, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith(4);

    fireEvent.keyDown(threeStars, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('Modal closes on Escape and restores focus to the trigger button', () => {
    function Demo() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Modal open={open} onClose={() => setOpen(false)} title="Test Modal">
            <button type="button">Inside</button>
          </Modal>
        </div>
      );
    }

    render(<Demo />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('CitySelect handles localStorage errors safely without crashing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    render(
      <CityProvider>
        <CitySelect />
      </CityProvider>
    );

    const select = screen.getByLabelText('Chọn thành phố');
    expect(select.value).toBe('ho-chi-minh');
    fireEvent.change(select, { target: { value: 'ha-noi' } });
    expect(select.value).toBe('ha-noi');
  });

  it('SearchBox debounces API calls by 300ms', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [{ id: '1', slug: 'm1', title: 'Phim 1' }] }), {
        status: 200,
      })
    );
    globalThis.fetch = fetchMock;

    render(
      <MemoryRouter>
        <SearchBox />
      </MemoryRouter>
    );

    const input = screen.getByLabelText('Tìm phim');
    fireEvent.change(input, { target: { value: 'than' } });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/movies?q=than');
  });
});
