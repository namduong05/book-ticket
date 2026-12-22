import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';

const inputStyle = 'mt-1 block w-full rounded-lg bg-raised p-2';

export function AdminMovieEditor({ movie, onSaved, onDeleted }) {
  const [draft, setDraft] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useMutation({
    mutationFn: () => apiFetch(`/api/admin/movies/${movie.id}`, { method: 'DELETE' }),
    onSuccess: onDeleted,
  });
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
          remove.reset();
          setConfirmDelete(false);
          const { title, synopsis, ageRating, posterUrl } = movie;
          setDraft({ title, synopsis, ageRating, posterUrl });
        }}
      >
        Sửa phim
      </Button>
      {draft && (
        <Modal open title="Sửa thông tin phim" onClose={() => !save.isPending && !remove.isPending && setDraft(null)}>
          {confirmDelete ? (
            <div className="space-y-3">
              <p>Xóa phim “{movie.title}” khỏi danh mục?</p>
              {remove.isError && <p role="alert">{remove.error.message}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={remove.isPending} onClick={() => setConfirmDelete(false)}>
                  Quay lại
                </Button>
                <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
                  Xác nhận xóa
                </Button>
              </div>
            </div>
          ) : (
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
              <Button type="button" variant="danger" disabled={save.isPending} onClick={() => setConfirmDelete(true)}>
                Xóa phim
              </Button>
            </form>
          )}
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

  const reviewsByMovie = new Map();
  for (const { reviews } of list.data.pages) {
    for (const review of reviews) {
      const { movie } = review;
      if (!reviewsByMovie.has(movie.id)) reviewsByMovie.set(movie.id, { movie, reviews: [] });
      reviewsByMovie.get(movie.id).reviews.push(review);
    }
  }
  return (
    <section className="space-y-3">
      {reviewsByMovie.size === 0 && <p>Chưa có đánh giá.</p>}
      {changeVisibility.isError && <p role="alert">{changeVisibility.error.message}</p>}
      {[...reviewsByMovie.values()].map(({ movie, reviews }) => (
        <section key={movie.id} className="space-y-3 rounded-xl border border-outline bg-panel p-4">
          <h2 className="break-words font-semibold">
            <Link to={`/movies/${movie.slug}`} className="hover:underline">{movie.title}</Link>
          </h2>
          <ul className="divide-y divide-outline">
            {reviews.map((review) => (
              <li key={review.id} className="space-y-2 py-3">
                <p className="font-medium text-gold-ink">{review.rating}/5 sao</p>
                <p className="break-words">{review.content}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={changeVisibility.isPending}
                  onClick={() => changeVisibility.mutate(review)}
                >
                  {review.isHidden ? 'Hiện đánh giá' : 'Ẩn đánh giá'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.hasNextPage && (
        <Button loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Tải thêm
        </Button>
      )}
    </section>
  );
}
