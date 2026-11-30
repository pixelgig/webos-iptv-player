import type { SeriesInfo, SeriesItem } from '../types';
import { ANIMEVERSE } from './animeverse';

const films = [
  {
    id: 'archive:the-dull-sword', name: 'Namakura Gatana (The Dull Sword)', year: 1917,
    director: 'Jun’ichi Kōuchi',
    path: "kouichi-junichi-namakura-gatana-1917-4-minute-restored-version/Kouichi_Jun'ichi_-_Namakura_Gatana_(1917)_-_4-minute_restored_version.mp4",
  },
  {
    id: 'archive:taros-train', name: 'Tarō-san no Kisha (Tarō’s Train)', year: 1929,
    director: 'Yasuji Murata',
    path: 'taro-san-no-kisha-1929/Tar%C3%B4-san%20no%20kisha%20(1929).mp4',
  },
];

export function animeArchiveSeries(categoryId: string): SeriesItem[] {
  return films.map(film => ({
    accountId: ANIMEVERSE.id, categoryId, seriesId: film.id, name: film.name,
    year: film.year, episodeCount: 1, poster: '', rating: '',
  }));
}

export function animeArchiveInfo(seriesId: string): SeriesInfo | null {
  const film = films.find(item => item.id === seriesId);
  if (!film) return null;
  return {
    seasons: [1],
    episodesBySeason: {
      1: [{
        id: film.id, title: film.name, season: 1, episode: 1, containerExtension: 'mp4',
        durationSecs: 0, plot: '', poster: '', subtitles: [],
      }],
    },
    backdrop: '', plot: '', cast: '', director: film.director, genre: '',
    releaseDate: '', episodeRunTimeMins: 0, poster: '', rating: '', imdbId: '', tmdbId: '',
    year: film.year,
  };
}

export function animeArchiveUrl(episodeId: string): string | undefined {
  const film = films.find(item => item.id === episodeId);
  return film && 'https://archive.org/download/' + film.path;
}
