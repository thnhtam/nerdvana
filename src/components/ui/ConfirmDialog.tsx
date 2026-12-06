interface Props { title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }

export default function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60" onClick={onCancel}>
      <div className="w-96 rounded-xl bg-panel p-5 shadow-2xl" onClick={e => e.stopPropagation()} role="dialog" aria-modal>
        <h2 className="mb-2 text-lg font-semibold">{title}</h2>
        <p className="mb-5 text-sm text-muted">{body}</p>
        <div className="flex justify-end gap-2">
          <button className="rounded-md bg-line px-4 py-2 hover:bg-white/15" onClick={onCancel}>Hủy</button>
          <button className="rounded-md bg-warn px-4 py-2 font-semibold text-bg hover:brightness-110" onClick={onConfirm} autoFocus>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
