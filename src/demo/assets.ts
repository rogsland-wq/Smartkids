import { normalizeActiveRole } from '../core/rbac';
import type { AvatarId, AvatarOption, UserRole } from '../types/app';

/**
 * Aset ilustrasi 3D lokal hasil generasi untuk Smart Kids Academy (Tahap 1 UI/UX).
 */
export const GENERATED_ASSETS = {
  mascotExplorer: '/src/assets/images/mascot_hero_explorer_1797770439113.jpg',
  worldMapPanorama: '/src/assets/images/world_map_panorama_1797770439726.jpg',
  subjectMathIsland: '/src/assets/images/subject_math_island_1797770443046.jpg',
  subjectScienceLab: '/src/assets/images/subject_science_lab_1797770454128.jpg',
  subjectBahasaIndonesia: '/src/assets/images/subject_bahasa_indonesia_1797814624725.jpg',
  subjectBahasaInggris: '/src/assets/images/subject_bahasa_inggris_1797814657995.jpg',
  subjectIpsNusantara: '/src/assets/images/subject_ips_nusantara_1797814669356.jpg',
  subjectPpknPancasila: '/src/assets/images/subject_ppkn_pancasila_1797814669599.jpg',
  subjectPendidikanAgama: '/src/assets/images/subject_pendidikan_agama_1797821108007.jpg',
  subjectSeniBudaya: '/src/assets/images/subject_seni_budaya_1797821108337.jpg',
  subjectTambahanKoding: '/src/assets/images/subject_tambahan_koding_1797821106723.jpg',
  avatarGirlScholar: '/src/assets/images/avatar_girl_scholar_1797770441206.jpg',
  avatarRobotBuddy: '/src/assets/images/avatar_robot_buddy_1797770442621.jpg',
  avatarParent: '/src/assets/images/avatar_parent_portrait_1798094307928.jpg',
} as const;

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'explorer',
    name: 'Bima Penjelajah',
    tagline: 'Suka berhitung & menjelajah pulau ilmu',
    imageUrl: GENERATED_ASSETS.mascotExplorer,
    accentBg: 'from-sky-100 to-blue-200',
  },
  {
    id: 'scholar',
    name: 'Naila Cendekia',
    tagline: 'Gemar membaca cerita & menggambar',
    imageUrl: GENERATED_ASSETS.avatarGirlScholar,
    accentBg: 'from-emerald-100 to-teal-200',
  },
  {
    id: 'robot',
    name: 'Kiki Robo Pintar',
    tagline: 'Teman belajar sains & teka-teki seru',
    imageUrl: GENERATED_ASSETS.avatarRobotBuddy,
    accentBg: 'from-violet-100 to-purple-200',
  },
];

export const PARENT_AVATAR: AvatarOption = {
  id: 'scholar',
  name: 'Avatar Orang Tua',
  tagline: 'Pendamping belajar anak di rumah',
  imageUrl: GENERATED_ASSETS.avatarParent,
  accentBg: 'from-indigo-100 to-purple-200',
};

export function getAvatarById(id: AvatarId): AvatarOption {
  return AVATAR_OPTIONS.find((item) => item.id === id) ?? AVATAR_OPTIONS[0];
}

export function getAvatarForRole(role: UserRole, id: AvatarId): AvatarOption {
  return normalizeActiveRole(role) === 'parent' ? PARENT_AVATAR : getAvatarById(id);
}
