import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type {
  CreateListingInput,
  Listing,
  ListingDetail,
  ListingFilters,
  ListingPage,
  ListingStatus,
} from '../types/marketplace.types';

const PAGE_SIZE = 16;

const LISTING_SELECT =
  'id, seller_id, category, title, description, price, currency, is_negotiable, condition, ' +
  'city, status, favorites_count, views_count, created_at, ' +
  'seller:profiles!listings_seller_id_fkey(id, full_name, avatar_url), ' +
  'images:listing_images(path, position)';

function encodeCursor(sortValue: string, id: string): string {
  return btoa(`${sortValue}|${id}`);
}
function decodeCursor(cursor: string): { sortValue: string; id: string } {
  const [sortValue, id] = atob(cursor).split('|');
  return { sortValue, id };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

function publicImageUrl(path: string): string {
  return supabase.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
}

function mapListing(row: any): Listing {
  const images = [...(row.images ?? [])].sort(
    (a: { position: number }, b: { position: number }) => a.position - b.position,
  );
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller?.full_name ?? '',
    sellerAvatarUrl: row.seller?.avatar_url ?? null,
    category: row.category,
    title: row.title,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    isNegotiable: row.is_negotiable,
    condition: row.condition,
    city: row.city,
    status: row.status,
    favoritesCount: row.favorites_count,
    viewsCount: row.views_count,
    imageUrls: images.map((image: { path: string }) => publicImageUrl(image.path)),
    createdAt: row.created_at,
  };
}

export const listingRepository = {
  async search(filters: ListingFilters, cursor?: string): Promise<ListingPage> {
    let q = supabase
      .from('listings')
      .select(LISTING_SELECT)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    if (filters.category) q = q.eq('category', filters.category);
    if (filters.city?.trim()) q = q.ilike('city', `%${filters.city.trim()}%`);
    if (filters.query?.trim())
      q = q.textSearch('search_tsv', filters.query.trim(), { type: 'plain', config: 'simple' });
    if (cursor) {
      const { sortValue, id } = decodeCursor(cursor);
      q = q.or(`created_at.lt.${sortValue},and(created_at.eq.${sortValue},id.lt.${id})`);
    }

    const { data, error } = await q;
    if (error) throw toAppError(error);
    const rows = data as any[];
    const items = rows.map(mapListing);
    const last = rows[rows.length - 1];
    return {
      items,
      nextCursor: rows.length === PAGE_SIZE && last ? encodeCursor(last.created_at, last.id) : null,
    };
  },

  async getById(id: string): Promise<ListingDetail> {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id ?? null;

    const [listingRes, favoriteRes] = await Promise.all([
      supabase.from('listings').select(LISTING_SELECT).eq('id', id).single(),
      userId
        ? supabase
            .from('bookmarks')
            .select('entity_id')
            .eq('entity_type', 'listing')
            .eq('entity_id', id)
            .eq('user_id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (listingRes.error) throw toAppError(listingRes.error);

    // Fire-and-forget view bump (not worth blocking the screen on).
    supabase.rpc('increment_listing_views', { p_listing: id }).then(() => undefined);

    return { ...mapListing(listingRes.data), isFavorite: !!favoriteRes.data };
  },

  async create(input: CreateListingInput): Promise<string> {
    const userId = await requireUserId();

    const { data: listing, error } = await supabase
      .from('listings')
      .insert({
        seller_id: userId,
        category: input.category,
        title: input.title.trim(),
        description: input.description.trim(),
        price: input.price,
        currency: input.currency,
        is_negotiable: input.isNegotiable,
        condition: input.condition ?? null,
        city: input.city.trim(),
      })
      .select('id')
      .single();
    if (error || !listing) throw toAppError(error);

    try {
      for (let i = 0; i < input.images.length; i++) {
        const image = input.images[i];
        const ext =
          image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/webp' ? 'webp' : 'jpg';
        const path = `${userId}/${listing.id}-${i}.${ext}`;
        const response = await fetch(image.uri);
        const body = await response.arrayBuffer();
        const { error: uploadError } = await supabase.storage
          .from('listing-images')
          .upload(path, body, { contentType: image.mimeType });
        if (uploadError) throw toAppError(uploadError);
        const { error: imageError } = await supabase
          .from('listing_images')
          .insert({ listing_id: listing.id, path, position: i });
        if (imageError) throw toAppError(imageError);
      }
    } catch (stepError) {
      await supabase.from('listings').delete().eq('id', listing.id);
      throw stepError;
    }

    return listing.id;
  },

  async setFavorite(listingId: string, favorite: boolean): Promise<void> {
    const userId = await requireUserId();
    if (favorite) {
      const { error } = await supabase.from('bookmarks').upsert(
        { user_id: userId, entity_type: 'listing', entity_id: listingId },
        { onConflict: 'user_id,entity_type,entity_id', ignoreDuplicates: true },
      );
      if (error) throw toAppError(error);
    } else {
      const { error } = await supabase
        .from('bookmarks')
        .delete()
        .eq('user_id', userId)
        .eq('entity_type', 'listing')
        .eq('entity_id', listingId);
      if (error) throw toAppError(error);
    }
  },

  async myListings(): Promise<Listing[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('listings')
      .select(LISTING_SELECT)
      .eq('seller_id', userId)
      .neq('status', 'removed')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return (data as any[]).map(mapListing);
  },

  async myFavorites(): Promise<Listing[]> {
    const userId = await requireUserId();
    const { data: marks, error } = await supabase
      .from('bookmarks')
      .select('entity_id')
      .eq('user_id', userId)
      .eq('entity_type', 'listing')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    const ids = (marks ?? []).map((m: { entity_id: string }) => m.entity_id);
    if (ids.length === 0) return [];
    const { data, error: listError } = await supabase
      .from('listings')
      .select(LISTING_SELECT)
      .in('id', ids)
      .in('status', ['active', 'sold']);
    if (listError) throw toAppError(listError);
    const byId = new Map((data as any[]).map((row) => [row.id, mapListing(row)]));
    return ids.map((id) => byId.get(id)).filter((l): l is Listing => !!l);
  },

  async setStatus(listingId: string, status: Extract<ListingStatus, 'active' | 'sold' | 'removed'>): Promise<void> {
    const { error } = await supabase.from('listings').update({ status }).eq('id', listingId);
    if (error) throw toAppError(error);
  },

  /** Opens (or finds) the buyer↔seller conversation for a listing. */
  async chatWithSeller(listingId: string): Promise<string> {
    const { data, error } = await supabase.rpc('get_or_create_listing_chat', {
      p_listing: listingId,
    });
    if (error) throw toAppError(error);
    return data as string;
  },
};
