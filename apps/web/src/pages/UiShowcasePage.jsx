import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Modal,
  RatingBars,
  RatingStars,
  Skeleton,
  Spinner,
  Tabs,
  Toast,
} from '../components/ui/index.js';

export function UiShowcasePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [rating, setRating] = useState(4);
  const [tab, setTab] = useState('now');
  const [toast, setToast] = useState('');

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">UI Design System (/__ui)</h1>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9AA3B8]">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9AA3B8]">Badges & Chips</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="P" />
          <Badge tone="K" />
          <Badge tone="T13" />
          <Badge tone="T16" />
          <Badge tone="T18" />
          <Badge tone="IMAX" />
          <Badge tone="FOUR_DX" />
          <Chip active>Đang chọn</Chip>
          <Chip>Mặc định</Chip>
          <Avatar name="Nguyễn An" />
          <Spinner />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9AA3B8]">Tabs, Rating & Modal</h2>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'now', label: 'Đang chiếu' },
            { value: 'soon', label: 'Sắp chiếu' },
          ]}
        />
        <div className="flex items-center gap-6">
          <RatingStars value={rating} onChange={setRating} />
          <div className="w-64">
            <RatingBars distribution={{ 5: 12, 4: 5, 3: 2, 2: 1, 1: 0 }} total={20} />
          </div>
        </div>
        <div className="flex gap-3">
          <Button onClick={() => setModalOpen(true)}>Mở Modal</Button>
          <Button variant="secondary" onClick={() => setToast('Đã lưu thao tác thành công!')}>
            Hiện Toast
          </Button>
        </div>
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Hộp thoại mẫu">
          <p className="text-sm text-[#9AA3B8]">Nhấn Esc hoặc nút đóng để thoát và trả focus.</p>
        </Modal>
        <Toast message={toast} tone="success" onClose={() => setToast('')} />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Skeleton variant="card" />
        <EmptyState title="Chưa có suất chiếu" description="Hãy chọn ngày khác." />
        <ErrorState message="Không thể tải dữ liệu." onRetry={() => {}} />
      </section>
    </div>
  );
}
