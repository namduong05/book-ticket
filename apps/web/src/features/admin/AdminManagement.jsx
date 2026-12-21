import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Modal } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';

const inputStyle = 'mt-1 block w-full rounded-lg bg-[#1B2030] p-2';

export function AdminMovieEditor({ movie, onSaved }) {
  const [draft, setDraft] = useState(null);
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/api/admin/movies/${movie.id}`, {
        method: 'PATCH',
        body: JSON.stringify(draft),
      }),
    onSuccess: async () => {
      await onSaved();
      setDraft(null);
    },
  });

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          save.reset();
          const { title, synopsis, ageRating, posterUrl } = movie;
          setDraft({ title, synopsis, ageRating, posterUrl });
        }}
      >
        Sửa phim
      </Button>
      {draft && (
        <Modal open title="Sửa thông tin phim" onClose={() => !save.isPending && setDraft(null)}>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            {Object.entries({ title: 'Tên phim', synopsis: 'Mô tả', posterUrl: 'Ảnh poster' }).map(
              ([key, label]) => (
                <label key={key} className="block">
                  {label}
                  <input
                    required
                    className={inputStyle}
                    value={draft[key]}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  />
                </label>
              )
            )}
            <label className="block">
              Phân loại độ tuổi
              <select
                className={inputStyle}
                value={draft.ageRating}
                onChange={(e) => setDraft({ ...draft, ageRating: e.target.value })}
              >
                {['P', 'K', 'T13', 'T16', 'T18'].map((rating) => (
                  <option key={rating}>{rating}</option>
                ))}
              </select>
            </label>
            {save.isError && <p role="alert">{save.error.message}</p>}
            <Button type="submit" loading={save.isPending}>
              Lưu
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function CancelShowtimeButton({ showtime, onSaved }) {
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation({
    mutationFn: () => apiFetch(`/api/admin/showtimes/${showtime.id}/cancel`, { method: 'POST' }),
    onSuccess: onSaved,
  });
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          cancel.reset();
          setConfirm(true);
        }}
      >
        Hủy suất
      </Button>
      <Modal
        open={confirm}
        title="Hủy suất chiếu"
        onClose={() => !cancel.isPending && setConfirm(false)}
      >
        <p>Hủy suất chiếu của phim {showtime.movie.title}?</p>
        {cancel.isError && (
          <p role="alert" className="mt-2">
            {cancel.error.message}
          </p>
        )}
        <Button
          className="mt-3"
          variant="danger"
          loading={cancel.isPending}
          onClick={() => cancel.mutate()}
        >
          Xác nhận hủy
        </Button>
      </Modal>
    </>
  );
}

export function AdminReviews({ userId }) {
  const list = useInfiniteQuery({
    queryKey: ['admin-reviews', userId],
    queryFn: ({ pageParam, signal }) =>
      apiFetch(`/api/admin/reviews${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`, {
        signal,
      }),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const changeVisibility = useMutation({
    mutationFn: ({ id, isHidden }) =>
      apiFetch(`/api/admin/reviews/${id}/hide`, {
        method: 'PATCH',
        body: JSON.stringify({ isHidden: !isHidden }),
      }),
    onSuccess: () => list.refetch(),
  });
  if (list.isPending) return <p role="status">Đang tải đánh giá…</p>;
  if (list.isError) return <Button onClick={() => list.refetch()}>Thử tải đánh giá lại</Button>;

  const reviews = list.data.pages.flatMap((page) => page.reviews);
  return (
    <section className="space-y-3">
      {reviews.length === 0 && <p>Chưa có đánh giá.</p>}
      {changeVisibility.isError && <p role="alert">{changeVisibility.error.message}</p>}
      {reviews.map((review) => (
        <article key={review.id} className="space-y-2 rounded-xl border border-[#262C3F] p-4">
          <h2 className="font-semibold">
            {review.movie.title} · {review.rating}/5
          </h2>
          <p className="break-words">{review.content}</p>
          <Button
            size="sm"
            variant="secondary"
            disabled={changeVisibility.isPending}
            onClick={() => changeVisibility.mutate(review)}
          >
            {review.isHidden ? 'Hiện đánh giá' : 'Ẩn đánh giá'}
          </Button>
        </article>
      ))}
      {list.hasNextPage && (
        <Button loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Tải thêm
        </Button>
      )}
    </section>
  );
}
