import {
  BookOpen,
  Calculator,
  FlaskConical,
  Globe,
  HeartHandshake,
  Palette,
  Shield,
  Sparkles,
} from 'lucide-react';
import { GENERATED_ASSETS } from '../../demo/assets';
import type { SubjectIconName } from '../../types/app';
import { GameImage } from './GameImage';

interface SubjectArtProps {
  subjectId: string;
  title: string;
  className?: string;
}

const SUBJECT_ART_MAP: Record<string, string> = {
  matematika: GENERATED_ASSETS.subjectMathIsland,
  ipas: GENERATED_ASSETS.subjectScienceLab,
  ipa: GENERATED_ASSETS.subjectScienceLab,
  'bahasa-indonesia': GENERATED_ASSETS.subjectBahasaIndonesia,
  'bahasa-inggris': GENERATED_ASSETS.subjectBahasaInggris,
  ips: GENERATED_ASSETS.subjectIpsNusantara,
  ppkn: GENERATED_ASSETS.subjectPpknPancasila,
  'pendidikan-agama': GENERATED_ASSETS.subjectPendidikanAgama,
  'seni-budaya': GENERATED_ASSETS.subjectSeniBudaya,
  tambahan: GENERATED_ASSETS.subjectTambahanKoding,
};

const DEFAULT_ICON_BY_SUBJECT: Record<string, SubjectIconName> = {
  matematika: 'calculator',
  'bahasa-indonesia': 'book-open',
  'bahasa-inggris': 'globe',
  ipas: 'flask',
  ipa: 'flask',
  ips: 'globe',
  ppkn: 'shield',
  'pendidikan-agama': 'heart-handshake',
  'seni-budaya': 'palette',
  tambahan: 'sparkles',
};

/**
 * Menampilkan ilustrasi diorama pulau 3D yang seragam untuk seluruh 8 mata pelajaran SD.
 */
export function SubjectArt({ subjectId, title, className = 'h-36 w-full' }: SubjectArtProps) {
  const imageSrc = SUBJECT_ART_MAP[subjectId] ?? GENERATED_ASSETS.subjectMathIsland;

  return (
    <GameImage
      src={imageSrc}
      alt={`Ilustrasi 3D ${title}`}
      fallbackTitle={title}
      className={`object-cover ${className}`}
    />
  );
}

interface SubjectIconProps {
  icon?: SubjectIconName;
  subjectId?: string;
  className?: string;
}

/**
 * Menampilkan ikon resmi untuk setiap mata pelajaran Smart Kids Academy.
 */
export function SubjectIcon({ icon, subjectId, className = 'h-5 w-5' }: SubjectIconProps) {
  const resolved = icon ?? (subjectId ? DEFAULT_ICON_BY_SUBJECT[subjectId] : undefined) ?? 'book-open';

  switch (resolved) {
    case 'calculator':
      return <Calculator className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'heart-handshake':
      return <HeartHandshake className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}
