'use client';

/**
 * Change or remove the profile photo. The picked image (JPG, PNG or WebP, up
 * to 5 MB) is centre-cropped to a square and resized to 320 x 320 in the
 * browser, so only a small JPEG (about 30 KB) is sent. The server checks it again.
 * On phones `capture` is not forced: staff can take a photo or pick one.
 */
import { Camera, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Button, ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import { Avatar } from './Avatar';
import { updateMyPhoto } from './data';
import type { PhotoErrorCode } from './types';
import { PHOTO_EDGE_PX, PHOTO_MAX_UPLOAD_BYTES, PHOTO_TYPES } from './validation';

type Status = { kind: 'idle' } | { kind: 'saved' } | { kind: 'removed' } | { kind: 'error'; code: PhotoErrorCode | 'wrong_type' | 'file_too_big' | 'network' };

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable image'));
    };
    image.src = url;
  });
}

/** Centre square crop, PHOTO_EDGE_PX square, JPEG 85%. */
async function toSquareJpeg(file: File): Promise<string> {
  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_EDGE_PX;
  canvas.height = PHOTO_EDGE_PX;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, PHOTO_EDGE_PX, PHOTO_EDGE_PX);
  context.drawImage(
    image,
    (image.naturalWidth - side) / 2,
    (image.naturalHeight - side) / 2,
    side,
    side,
    0,
    0,
    PHOTO_EDGE_PX,
    PHOTO_EDGE_PX,
  );
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function PhotoPicker({ name, initialPhoto }: { name: string; initialPhoto: string | null }) {
  const t = useTranslations('profile.photo');
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(initialPhoto);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const save = async (dataUrl: string | null) => {
    setBusy(true);
    try {
      const result = await updateMyPhoto(dataUrl);
      if (result.status === 'saved') {
        setPhoto(result.photo);
        setStatus({ kind: dataUrl === null ? 'removed' : 'saved' });
        router.refresh(); // the header avatar updates too
      } else {
        setStatus({ kind: 'error', code: result.code });
      }
    } catch {
      setStatus({ kind: 'error', code: 'network' });
    } finally {
      setBusy(false);
    }
  };

  const onChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // picking the same file again still triggers a change
    if (!file) return;
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
      setStatus({ kind: 'error', code: 'wrong_type' });
      return;
    }
    if (file.size > PHOTO_MAX_UPLOAD_BYTES) {
      setStatus({ kind: 'error', code: 'file_too_big' });
      return;
    }
    try {
      await save(await toSquareJpeg(file));
    } catch {
      setStatus({ kind: 'error', code: 'invalid_image' });
    }
  };

  const message =
    status.kind === 'saved'
      ? t('saved')
      : status.kind === 'removed'
        ? t('removed')
        : status.kind === 'error'
          ? t(`errors.${status.code}`)
          : null;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative">
        <Avatar name={name} photo={photo} size={112} className={cn('ring-4', busy && 'opacity-60')} />
        <label
          htmlFor={inputId}
          className="absolute -bottom-1 -right-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-lime text-forest shadow-soft ring-4 ring-white transition-transform active:scale-[0.97]"
        >
          <Camera aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          <span className="sr-only">{photo ? t('change') : t('add')}</span>
        </label>
      </div>
      <div className="flex flex-col items-center gap-2 sm:items-start">
        <input
          ref={input}
          id={inputId}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          onChange={onChange}
          disabled={busy}
          className="sr-only"
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="secondary" onClick={() => input.current?.click()} loading={busy}>
            <Camera aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
            {photo ? t('change') : t('add')}
          </Button>
          {photo && (
            <Button type="button" variant="ghost" onClick={() => void save(null)} disabled={busy}>
              <Trash2 aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              {t('remove')}
            </Button>
          )}
        </div>
        <p className="text-center text-sm text-ink-muted sm:text-left">{t('hint')}</p>
        <p role="status" aria-live="polite" className={cn('text-sm font-semibold', status.kind === 'error' ? 'text-danger' : 'text-forest')}>
          {message}
        </p>
      </div>
    </div>
  );
}
