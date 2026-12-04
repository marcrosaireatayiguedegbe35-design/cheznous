import { Controller, Get, Param, Query } from '@nestjs/common';
import { CATALOG, getCategory } from '../core/catalog';
import { Neighborhood, Page } from '../core/models';
import { fail } from '../core/util';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

@Controller()
export class CatalogController {
  @Get('catalog/categories') categories() {
    return CATALOG.filter((c) => c.phase === 1);
  }
  @Get('catalog/categories/:code') category(@Param('code') code: string) {
    return getCategory(code) ?? fail(404, 'category_not_found');
  }

  /** Recherche de quartier avec alias, insensible aux accents. */
  @Get('geo/neighborhoods') async neighborhoods(
    @Query('q') q?: string,
    @Query('city') city?: string,
  ) {
    const all: any[] = await Neighborhood.find(city ? { citySlug: city } : {})
      .sort({ name: 1 })
      .lean();
    const needle = norm(q ?? '').trim();
    return all
      .filter(
        (n) =>
          !needle || [n.name, ...(n.aliases ?? [])].some((s: string) => norm(s).includes(needle)),
      )
      .map((n) => ({
        slug: n.slug,
        name: n.name,
        city: n.city,
        citySlug: n.citySlug,
        center: { lat: n.center.coordinates[1], lng: n.center.coordinates[0] },
        description: n.description,
      }));
  }
  @Get('geo/cities') async cities() {
    const all: any[] = await Neighborhood.find().lean();
    const seen = new Map<string, string>();
    for (const n of all) seen.set(n.citySlug, n.city);
    return [...seen].map(([slug, name]) => ({ slug, name }));
  }

  @Get('pages/:slug') async page(@Param('slug') slug: string) {
    const p: any = await Page.findOne({ slug }).lean();
    return p ?? fail(404, 'page_not_found');
  }
}
