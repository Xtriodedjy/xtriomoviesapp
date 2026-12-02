export type MembershipTier = 'free' | 'premium';
export type AccountStatus = 'active' | 'suspended';
export type UserRole = 'user' | 'admin';
export type PlaybackType = 'hls' | 'mp4' | 'embed' | 'external' | 'metadata_only';
export type AvailabilityStatus = 'available' | 'restricted' | 'unavailable';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  membership: MembershipTier;
  accountStatus: AccountStatus;
  subscriptionExpiry?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MovieDoc {
  movieId: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl?: string;
  trailerUrl?: string;
  releaseDate: string;
  genres: string[];
  duration: number;
  rating: number;
  membershipRequired: MembershipTier;
  featured: boolean;
  sectionTag?: 'trending' | 'popular' | 'latest' | 'catalog';
  sourceIds?: string[];
  metadataProvider?: string;
  metadataProviderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SeriesDoc {
  seriesId: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl?: string;
  releaseDate: string;
  genres: string[];
  rating: number;
  seasonsCount: number;
  membershipRequired: MembershipTier;
  featured: boolean;
  metadataProvider?: string;
  metadataProviderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EpisodeDoc {
  episodeId: string;
  seriesId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description?: string;
  duration: number;
  thumbnailUrl?: string;
  membershipRequired: MembershipTier;
  sourceIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryDoc {
  categoryId: string;
  name: string;
  slug: string;
  displayOrder: number;
  createdAt?: unknown;
}

export interface StreamingSourceDoc {
  sourceId: string;
  movieId: string;
  contentType: 'movie' | 'episode';
  provider: string;
  playbackType: PlaybackType;
  sourceUrl: string;
  subtitleUrl?: string;
  quality?: string;
  availability: AvailabilityStatus;
  membershipRequired: MembershipTier;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WatchHistoryDoc {
  entryId: string;
  uid: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  title: string;
  posterUrl?: string;
  progressSeconds: number;
  durationSeconds: number;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteDoc {
  favId: string;
  uid: string;
  contentId: string;
  contentType: 'movie' | 'series';
  listType: 'mylist' | 'favorite';
  title: string;
  posterUrl?: string;
  createdAt?: unknown;
}

export interface NotificationDoc {
  notifId: string;
  targetUid: string;
  title: string;
  message: string;
  category: 'release' | 'membership' | 'system';
  read: boolean;
  createdAt?: unknown;
}

export interface HomepageSettingsDoc {
  settingId: string;
  heroHeadline?: string;
  heroSubheadline?: string;
  announcementBanner?: string;
  showAnnouncement?: boolean;
  updatedAt?: unknown;
}

export interface ApiConfigSettingsDoc {
  settingId: string;
  rapidApiHost?: string;
  rapidApiSearchPath?: string;
  rapidApiDetailsPath?: string;
  rapidApiSeriesPath?: string;
  rapidApiEpisodesPath?: string;
  rapidApiSourcesPath?: string;
  searchQueryParam?: string;
  searchHttpMethod?: 'GET' | 'POST';
  searchBodyTemplate?: string;
  updatedAt?: unknown;
}

export interface RapidApiSearchResult {
  externalId: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  releaseDate: string;
  rating: number;
  duration: number;
  mediaType: 'movie' | 'series';
  genres: string[];
  provider: string;
  rawStreamingOptions?: unknown;
}
