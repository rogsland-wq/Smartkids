import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import {
  isCloudImageReference,
  resolveQuestionImageUrl,
} from '../../services/questionUploadService';

interface QuestionImagePreviewProps {
  imageKey: string;
  alt: string;
  className?: string;
}

/**
 * Merender gambar pendukung soal secara lintas perangkat baik dari URL HTTPS
 * Firebase Storage maupun referensi `cloud-media://{mediaId}` di Cloud Firestore.
 */
export function QuestionImagePreview({
  imageKey,
  alt,
  className = 'w-24 h-16 object-contain rounded-lg bg-white border border-slate-200',
}: QuestionImagePreviewProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() =>
    imageKey.startsWith('https://') ? imageKey : null
  );
  const [loading, setLoading] = useState<boolean>(() => imageKey.startsWith('cloud-media://'));
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!isCloudImageReference(imageKey)) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }

    if (imageKey.startsWith('https://')) {
      setResolvedUrl(imageKey);
      setLoading(false);
      return;
    }

    setLoading(true);
    void resolveQuestionImageUrl(imageKey).then((url) => {
      if (!active) return;
      setResolvedUrl(url);
      setFailed(!url);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [imageKey]);

  if (!isCloudImageReference(imageKey)) return null;

  if (loading) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100 text-[11px] font-semibold text-slate-500 animate-pulse`}
      >
        Memuat...
      </div>
    );
  }

  if (failed || !resolvedUrl) {
    return (
      <div
        className={`${className} flex items-center justify-center gap-1 bg-slate-100 text-[11px] font-semibold text-slate-500`}
      >
        <ImageIcon className="h-4 w-4" aria-hidden="true" />
        Gambar
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
