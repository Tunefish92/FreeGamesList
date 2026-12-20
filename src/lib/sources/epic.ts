import { genresFromText } from "../genres";
import { cached, fetchJson } from "../http";
import { modesFromText } from "../modes";
import { clip } from "../normalize";
import type { Game } from "../types";
import type { Lang } from "../i18n";

interface PromoWindow {
  startDate: string;
  endDate: string;
  discountSetting: { discountPercentage: number };
}

interface EpicElement {
  id: string;
  title: string;
  description: string;
  offerType: string;
  productSlug: string | null;
  urlSlug: string | null;
  keyImages: { type: string; url: string }[];
  seller?: { name: string };
  categories?: { path: string }[];
  catalogNs?: { mappings?: { pageSlug: string; pageType: string }[] | null };
  offerMappings?: { pageSlug: string; pageType: string }[] | null;
  price?: { totalPrice: { discountPrice: number; originalPrice: number; currencyCode: string } };
  promotions: {
    promotionalOffers: { promotionalOffers: PromoWindow[] }[];
    upcomingPromotionalOffers: { promotionalOffers: PromoWindow[] }[];
  } | null;
}

interface EpicResponse {
  data: { Catalog: { searchStore: { elements: EpicElement[] } } };
}

const IMAGE_PREFERENCE = ["OfferImageWide", "DieselStoreFrontWide", "featuredMedia", "Thumbnail", "OfferImageTall"];

function pickImage(el: EpicElement): string {
  for (const type of IMAGE_PREFERENCE) {
    const img = el.keyImages.find((k) => k.type === type);
    if (img) return img.url;
  }
  return el.keyImages[0]?.url ?? "";
}

function slugOf(el: EpicElement): string | undefined {
  const mapping =
    el.offerMappings?.find((m) => m.pageType === "productHome") ??
    el.catalogNs?.mappings?.find((m) => m.pageType === "productHome");
  return mapping?.pageSlug ?? el.productSlug?.replace(/\/home$/, "") ?? undefined;
}

/** Epic marks "free" promotions with discountPercentage 0 (= pay 0 %). */
function freeWindow(groups: { promotionalOffers: PromoWindow[] }[] | undefined): PromoWindow | undefined {
  return groups?.flatMap((g) => g.promotionalOffers).find((p) => p.discountSetting.discountPercentage === 0);
}

/**
 * True for entries Epic files under its free-games giveaway feed. The holiday "mystery games"
 * come with an original price of 0, so the price alone can't tell them from games that are free
 * anyway.
 */
function isGiveawayFeed(el: EpicElement): boolean {
  return el.categories?.some((c) => c.path === "freegames") ?? false;
}

/** True for a mystery-game slot whose game Epic hasn't revealed yet ("Mystery Game 6 - …"). */
function isUnrevealedMystery(el: EpicElement): boolean {
  return /^mystery game\b/i.test(el.title) || el.productSlug === "[]";
}

/** Epic's placeholder seller on mystery-game giveaways; not the game's real publisher. */
const PLACEHOLDER_SELLERS = new Set(["Epic Dev Test Account"]);

/**
 * Fetches Epic's current and upcoming giveaways for one region and language from the public
 * free-games feed, skipping games that are permanently free (the F2P sources list those).
 */
export async function fetchEpic(country: string, lang: Lang): Promise<Game[]> {
  const locale = lang === "de" ? "de" : "en-US";
  return cached(`epic:${country}:${lang}`, 30 * 60_000, async () => {
    const url = `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=${locale}&country=${country}&allowCountries=${country}`;
    const json = await fetchJson<EpicResponse>(url);
    const now = Date.now();
    const games: Game[] = [];

    for (const el of json.data.Catalog.searchStore.elements) {
      const active = freeWindow(el.promotions?.promotionalOffers);
      const upcoming = freeWindow(el.promotions?.upcomingPromotionalOffers);
      const isFreeNow =
        !!active && el.price?.totalPrice.discountPrice === 0 && new Date(active.startDate).getTime() <= now;
      const window = isFreeNow ? active : upcoming;
      if (!window) {
        continue;
      }
      if (isUnrevealedMystery(el)) {
        continue;
      }
      // Games that are permanently free anyway are covered by the F2P sources; mystery-game
      // giveaways also have no price but sit in the giveaway feed.
      const total = el.price?.totalPrice;
      if (!total?.originalPrice && !isGiveawayFeed(el)) {
        continue;
      }

      const slug = slugOf(el);
      const text = `${el.title} ${el.description}`;
      const genres = genresFromText(text);
      games.push({
        id: `epic-${el.id}`,
        title: el.title,
        store: "epic",
        offer: "giveaway",
        kind: el.offerType === "ADD_ON" ? "dlc" : "game",
        genres,
        modes: modesFromText(text, "giveaway", genres),
        devices: ["windows"],
        image: pickImage(el),
        description: clip(el.description),
        url: slug
          ? `https://store.epicgames.com/${locale}/p/${slug}`
          : `https://store.epicgames.com/${locale}/free-games`,
        price: total?.originalPrice ? { amount: total.originalPrice / 100, currency: total.currencyCode } : undefined,
        startDate: window.startDate,
        endDate: window.endDate,
        upcoming: !isFreeNow,
        publisher: el.seller && !PLACEHOLDER_SELLERS.has(el.seller.name) ? el.seller.name : undefined,
        popularity: 10_000,
        sources: ["epic"],
      });
    }
    return games;
  });
}
