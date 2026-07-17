export const LISTING_CATEGORIES = [
  'books',
  'laptops',
  'phones',
  'furniture',
  'calculators',
  'room_rental',
  'apartment_rental',
  'services',
  'other',
] as const;
export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const LISTING_CONDITIONS = ['new', 'like_new', 'good', 'fair'] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

export type ListingStatus = 'active' | 'sold' | 'expired' | 'removed';
export type ListingCurrency = 'IQD' | 'USD';

export interface Listing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerAvatarUrl: string | null;
  category: ListingCategory;
  title: string;
  description: string;
  price: number;
  currency: ListingCurrency;
  isNegotiable: boolean;
  condition: ListingCondition | null;
  city: string;
  status: ListingStatus;
  favoritesCount: number;
  viewsCount: number;
  imageUrls: string[];
  createdAt: string;
}

export interface ListingDetail extends Listing {
  isFavorite: boolean;
}

export interface ListingFilters {
  query?: string;
  category?: ListingCategory;
  city?: string;
}

export interface CreateListingInput {
  category: ListingCategory;
  title: string;
  description: string;
  price: number;
  currency: ListingCurrency;
  isNegotiable: boolean;
  condition?: ListingCondition;
  city: string;
  images: { uri: string; mimeType: string }[];
}

export interface ListingPage {
  items: Listing[];
  nextCursor: string | null;
}

/** "12,500 IQD" / "$40" style price label. */
export function formatPrice(price: number, currency: ListingCurrency): string {
  const amount = price.toLocaleString('en-US');
  return currency === 'USD' ? `$${amount}` : `${amount} IQD`;
}
