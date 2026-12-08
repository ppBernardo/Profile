/** Fio narrativo do site: a ordem dos capítulos e a frase que conduz de uma seção à próxima. */
import type { Lang } from '../i18n/messages';

/** Capítulos, na ordem em que aparecem na página. */
export const CHAPTERS = ['inicio', 'sobre', 'commits', 'agora', 'campanhas', 'frota', 'holocrons', 'contato'] as const;
export type ChapterId = (typeof CHAPTERS)[number];

export type SeamGlyph = 'saber' | 'grid' | 'phone' | 'jump' | 'radar' | 'crystal';

/** Pontes entre seções: qual capítulo anunciam e com que desenho. */
export const SEAMS: Record<string, { glyph: SeamGlyph; dir: 1 | -1 }> = {
  sobre: { glyph: 'saber', dir: 1 },
  commits: { glyph: 'grid', dir: -1 },
  agora: { glyph: 'phone', dir: 1 },
  campanhas: { glyph: 'jump', dir: -1 },
  frota: { glyph: 'radar', dir: 1 },
  holocrons: { glyph: 'crystal', dir: -1 },
};

interface StoryCopy {
  next: string;
  home: string;
  /** Frase de passagem para cada capítulo. */
  lines: Record<string, string>;
}

export const STORY: Record<Lang, StoryCopy> = {
  pt: {
    next: 'a seguir',
    home: 'início',
    lines: {
      sobre: 'Antes das missões, quem pilota.',
      commits: 'Do discurso à prática: o diário de bordo.',
      agora: 'O que está em órbita agora.',
      campanhas: 'A rota que trouxe até aqui.',
      frota: 'O arsenal que essa jornada forjou.',
      holocrons: 'O que ficou guardado de cada batalha.',
    },
  },
  en: {
    next: 'up next',
    home: 'home',
    lines: {
      sobre: 'Before the missions, the pilot.',
      commits: 'From words to practice: the logbook.',
      agora: 'What is in orbit right now.',
      campanhas: 'The route that led here.',
      frota: 'The arsenal this journey forged.',
      holocrons: 'What was kept from every battle.',
    },
  },
  es: {
    next: 'a continuación',
    home: 'inicio',
    lines: {
      sobre: 'Antes de las misiones, quién pilota.',
      commits: 'Del discurso a la práctica: el diario de a bordo.',
      agora: 'Lo que está en órbita ahora.',
      campanhas: 'La ruta que trajo hasta aquí.',
      frota: 'El arsenal que forjó este viaje.',
      holocrons: 'Lo que se guardó de cada batalla.',
    },
  },
};
