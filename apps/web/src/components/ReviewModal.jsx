import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { Button, Modal, RatingStars } from './ui/index.js';

export function ReviewModal({ open, onClose, movieSlug, onSuccess }) {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/movies/${movieSlug}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating,
          title: title.trim() || undefined,
          content: content.trim(),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['movie-reviews', movieSlug] });
      queryClient.invalidateQueries({ queryKey: ['movie', movieSlug] });
      queryClient.invalidateQueries({ queryKey: ['review-eligibility', movieSlug] });
      setTitle('');
      setContent('');
      setError('');
      onSuccess?.();
      onClose();
    },
    onError: (err) => {
      setError(err.message || 'Không thể gửi đánh giá');
    },
  });

  function handleSubmit(e) {
    e.preventDefault();
    if (content.trim().length < 10) {
      setError('Nội dung đánh giá cần tối thiểu 10 ký tự.');
      return;
    }
    setError('');
    mutation.mutate();
  }

  return (
    <Modal open={open} onClose={onClose} title="Viết đánh giá phim">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-[12px] border border-[#E5484D]/40 bg-[#E5484D]/10 p-3 text-sm text-[#E5484D]" role="alert">
            {error}
          </div>
        )}
        <div>
          <span className="mb-1.5 block text-sm font-medium text-[#9AA3B8]">Chấm điểm</span>
          <RatingStars value={rating} onChange={setRating} size="lg" />
        </div>
        <div>
          <label htmlFor="review-title" className="mb-1 block text-sm font-medium text-[#9AA3B8]">
            Tiêu đề (tuỳ chọn)
          </label>
          <input
            id="review-title"
            type="text"
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="review-content" className="mb-1 block text-sm font-medium text-[#9AA3B8]">
            Nội dung (10–2000 ký tự)
          </label>
          <textarea
            id="review-content"
            rows={4}
            required
            minLength={10}
            maxLength={2000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Gửi đánh giá
          </Button>
        </div>
      </form>
    </Modal>
  );
}
